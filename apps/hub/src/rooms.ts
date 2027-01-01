import {
  createRoom, gameTime, nextAlarm, phoneView, step,
  type AskOut, type Games, type HostCommand, type Room, type RoomEvent, type ServerMessage,
} from '@urcade/engine'
import type { Lang, Seed } from '@urcade/sdk'
import { cleanCode, hashKey, newCode, newKey } from './secrets.ts'
import type { Store } from './store.ts'

const CODE_LENGTH = 5
const HANDOVER_LENGTH = 8
const HANDOVER_MS = 5 * 60_000
const MAX_ROOMS = 50

/** One open connection. The hub has at most one per device. */
export type Phone = {
  readonly device: string
  room: string | null
  send(message: ServerMessage): void
  /** Says why, then closes. */
  bye(why: 'replaced' | 'removed' | 'moved' | 'closed'): void
}

export type RoomsOptions = {
  store: Store
  games: Games
  now: () => number
  /** Asks the model. null when it failed or is off. Must never reject. */
  ask: (ask: AskOut) => Promise<unknown>
  /** The public address, when there is one. */
  address: () => string | null
  /** Whether one is on its way. */
  waiting: () => boolean
  mayHost: (device: string) => boolean
  isOn: (game: string) => boolean
  log: (line: string) => void
}

/** Keeps every room: saves it, wakes it on time, and shows each phone its own view. */
export class Rooms {
  private readonly o: RoomsOptions
  private readonly rooms = new Map<string, Room>()
  private readonly alarms = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly phones = new Map<string, Phone>()
  private readonly handovers = new Map<string, { room: string; seat: string; until: number }>()
  /** What was saved last, so nothing is written or sent when nothing has changed. */
  private readonly saved = new Map<string, string>()
  /** What each phone was shown last. A phone gets a view only when there's something new for it. */
  private readonly shown = new WeakMap<Phone, string>()

  constructor(o: RoomsOptions) {
    this.o = o
  }

  /** Brings back the rooms from before a restart. */
  load(): void {
    const now = this.o.now()
    const aliveAt = this.o.store.aliveAt() ?? now
    for (const room of this.o.store.rooms()) {
      this.rooms.set(room.code, room)
      this.dispatch(room.code, { type: 'restart', aliveAt })
    }
  }

  stop(): void {
    this.o.store.touch(this.o.now())
    for (const alarm of this.alarms.values()) clearTimeout(alarm)
    this.alarms.clear()
    // No goodbye: the phones should keep trying until the hub is back.
    this.phones.clear()
  }

  get anyPlaying(): boolean {
    return [...this.rooms.values()].some((r) => r.clock.since !== null)
  }

  open(lang: Lang): string | null {
    if (this.rooms.size >= MAX_ROOMS) return null
    let code = newCode(CODE_LENGTH)
    while (this.rooms.has(code)) code = newCode(CODE_LENGTH)
    const seed = [...crypto.getRandomValues(new Int32Array(4))] as Seed
    const room = createRoom({ code, lang, seed, now: this.o.now() })
    this.rooms.set(code, room)
    this.save(room)
    this.schedule(room)
    return code
  }

  /** The room that has invited this AI agent. */
  roomOfAgent(device: string): string | null {
    for (const room of this.rooms.values()) if (room.agents.includes(device) && !room.banned.includes(device)) return room.code
    return null
  }

  /** For the agents' seats, which need the schema of the moves. Never sent anywhere as it is. */
  peek(code: string): Room | undefined {
    return this.rooms.get(code)
  }

  secondsLeft(code: string): number | null {
    const room = this.rooms.get(code)
    return room?.running ? Math.max(0, Math.round((room.running.endsAt - gameTime(room, this.o.now())) / 1000)) : null
  }

  hasAnySeat(device: string): boolean {
    return [...this.rooms.values()].some((r) => r.seats.some((s) => s.device === device))
  }

  /** Whether this device belongs in that room already. */
  hasSeat(device: string, rawCode: string): boolean {
    return this.rooms.get(cleanCode(rawCode))?.seats.some((s) => s.device === device) ?? false
  }

  close(code: string): boolean {
    if (!this.rooms.delete(code)) return false
    this.saved.delete(code)
    clearTimeout(this.alarms.get(code))
    this.alarms.delete(code)
    for (const [key, h] of this.handovers) if (h.room === code) this.handovers.delete(key)
    this.o.store.deleteRoom(code)
    for (const phone of [...this.phones.values()]) {
      if (phone.room !== code) continue
      phone.room = null
      phone.bye('closed')
    }
    return true
  }

  /** What an admin sees. Built from what everyone in the room may see, and less. */
  overview() {
    const now = this.o.now()
    return [...this.rooms.values()].map((room) => {
      // Without the running game: an admin has no business seeing it, not even by accident.
      const view = phoneView({ ...room, running: null, results: null }, null, now, this.o.games)
      return {
        code: view.code,
        lang: view.lang,
        status: view.status,
        game: room.running?.id ?? view.chosen?.game ?? null,
        people: view.people.map(({ name, here, watching }) => ({ name, here, watching })),
      }
    })
  }

  // Phones

  connected(phone: Phone): void {
    const old = this.phones.get(phone.device)
    this.phones.set(phone.device, phone)
    if (!old) return
    const left = old.room
    old.room = null
    old.bye('replaced')
    // The new tab may never enter the room, so the seat isn't taken for connected.
    if (left) this.dispatch(left, { type: 'disconnect', device: phone.device })
  }

  disconnected(phone: Phone): void {
    if (this.phones.get(phone.device) !== phone) return // another tab has taken over
    this.phones.delete(phone.device)
    if (phone.room) this.dispatch(phone.room, { type: 'disconnect', device: phone.device })
  }

  /** Into a room: back to the seat, or to watch. false when there's no such room. */
  enter(phone: Phone, rawCode: string): boolean {
    const code = cleanCode(rawCode)
    const room = this.rooms.get(code)
    if (!room) return false
    if (phone.room && phone.room !== code) {
      const left = phone.room
      phone.room = null
      this.dispatch(left, { type: 'disconnect', device: phone.device })
    }
    phone.room = code
    if (room.banned.includes(phone.device)) {
      phone.room = null
      phone.bye('removed')
    } else if (room.seats.some((s) => s.device === phone.device)) {
      this.dispatch(code, { type: 'connect', device: phone.device })
    } else {
      this.shown.delete(phone)
      this.show(phone)
    }
    return true
  }

  join(phone: Phone, name: string, avatar: string): void {
    if (!phone.room) return phone.send({ t: 'no', code: 'no-room' })
    const { device } = phone
    this.tell(phone, this.dispatch(phone.room, { type: 'join', device, name, avatar, mayHost: this.o.mayHost(device) }))
  }

  move(phone: Phone, m: { id: string; no: number; move: string; input: unknown }): void {
    if (!phone.room) return phone.send({ t: 'no', code: 'no-room', id: m.id })
    const refused = this.dispatch(phone.room, {
      type: 'move', device: phone.device, id: m.id, phaseNo: m.no, move: m.move, input: m.input,
    })
    phone.send(refused ? { t: 'no', code: refused, id: m.id } : { t: 'ok', id: m.id })
  }

  wish(phone: Phone, game: string | null): void {
    if (!phone.room) return phone.send({ t: 'no', code: 'no-room' })
    if (game !== null && !this.o.isOn(game)) return phone.send({ t: 'no', code: 'no-game' })
    this.tell(phone, this.dispatch(phone.room, { type: 'wish', device: phone.device, game }))
  }

  host(phone: Phone, command: HostCommand): void {
    if (!phone.room) return phone.send({ t: 'no', code: 'no-room' })
    if (command.do === 'choose' && !this.o.isOn(command.game)) return phone.send({ t: 'no', code: 'no-game' })
    const game = command.do === 'start' ? this.rooms.get(phone.room)?.chosen?.game : undefined
    const used = game === undefined ? {} : { used: this.o.store.used(game) }
    this.tell(phone, this.dispatch(phone.room, { type: 'host', device: phone.device, command, ...used }))
  }

  /** A one-time code that moves a seat to the phone that uses it. Only the host gets one. */
  handover(phone: Phone, seat: string): void {
    const room = phone.room ? this.rooms.get(phone.room) : undefined
    const me = room?.seats.find((s) => s.device === phone.device)
    if (!room || !me || me.id !== room.host) return phone.send({ t: 'no', code: 'not-host' })
    if (!room.seats.some((s) => s.id === seat && s.device !== null)) return phone.send({ t: 'no', code: 'no-seat' })
    const now = this.o.now()
    for (const [key, h] of this.handovers) {
      if (h.until < now || (h.room === room.code && h.seat === seat)) this.handovers.delete(key)
    }
    const code = newCode(HANDOVER_LENGTH)
    const until = now + HANDOVER_MS
    this.handovers.set(code, { room: room.code, seat, until })
    phone.send({ t: 'handover', seat, code, until })
  }

  /** A key for an AI agent's seat. It dies with the room, or when the host removes the seat. */
  invite(phone: Phone): void {
    const room = phone.room ? this.rooms.get(phone.room) : undefined
    const me = room?.seats.find((s) => s.device === phone.device)
    if (!room || !me || me.id !== room.host) return phone.send({ t: 'no', code: 'not-host' })
    const key = newKey()
    const refused = this.dispatch(room.code, { type: 'invite', device: hashKey(key) })
    if (refused) return phone.send({ t: 'no', code: refused })
    phone.send({ t: 'invite', key })
  }

  /** false when the code is wrong, used or too old. */
  claim(phone: Phone, rawCode: string): boolean {
    const code = cleanCode(rawCode)
    const h = this.handovers.get(code)
    if (!h || h.until < this.o.now() || h.room !== phone.room) return false
    const refused = this.dispatch(h.room, { type: 'handover', seat: h.seat, device: phone.device })
    // A phone that already has a seat can't take another. The code stays good for the right one.
    if (!refused) this.handovers.delete(code)
    this.tell(phone, refused)
    return true
  }

  private tell(phone: Phone, refused: string | undefined): void {
    if (refused) phone.send({ t: 'no', code: refused })
  }

  // The engine

  /** Gives back why it was refused, if it was. */
  dispatch(code: string, event: RoomEvent): string | undefined {
    const room = this.rooms.get(code)
    if (!room) return 'no-room'
    const now = this.o.now()
    const result = step(room, event, now, this.o.games)
    if (result.error) this.o.log(`game "${room.running?.id}" made a mistake: ${where(result.error)}`)

    this.rooms.set(code, result.room)
    // Saved before anyone sees it, so a crash can't take back what a phone has shown.
    const changed = this.save(result.room)
    if (result.used) this.keepUsed(result.used)

    for (const { device, why } of result.bye) {
      const phone = this.phones.get(device)
      if (phone?.room !== code) continue
      phone.room = null
      phone.bye(why)
    }
    if (result.closed) {
      this.close(code)
      return result.refused
    }
    this.schedule(result.room)
    if (changed) this.showRoom(code)
    // Someone who comes back needs a view even when nothing is new.
    else if (event.type === 'connect') this.showOne(event.device)
    for (const ask of result.asks) this.askModel(code, ask)
    return result.refused
  }

  /** Whether there was anything new. A disk that's full mustn't stop the game. */
  private save(room: Room): boolean {
    const text = JSON.stringify(room)
    if (this.saved.get(room.code) === text) return false
    this.saved.set(room.code, text)
    try {
      this.o.store.saveRoom(room)
    } catch (e) {
      this.o.log(`a room could not be saved: ${e instanceof Error ? e.name : 'error'}`)
    }
    return true
  }

  private keepUsed(used: { game: string; ids: string[] }): void {
    try {
      this.o.store.use(used.game, used.ids)
    } catch (e) {
      this.o.log(`used questions could not be saved: ${e instanceof Error ? e.name : 'error'}`)
    }
  }

  private show(phone: Phone): void {
    const room = phone.room && this.rooms.get(phone.room)
    if (!room) return
    let view
    try {
      view = phoneView(room, phone.device, this.o.now(), this.o.games)
    } catch (e) {
      // A game that can't be shown is over. Everyone is back in the lobby, with their points.
      this.o.log(`game "${room.running?.id}" could not be shown: ${where(e instanceof Error ? e : new Error())}`)
      if (room.running) this.dispatch(room.code, { type: 'broke' })
      return
    }
    const message = { t: 'room', view, address: this.o.address(), waiting: this.o.waiting() } as const
    // Time passes on the phone by itself, so that alone is nothing new.
    const text = JSON.stringify({ ...message, view: { ...view, play: view.play && { ...view.play, left: 0 } } })
    if (this.shown.get(phone) === text) return
    this.shown.set(phone, text)
    phone.send(message)
  }

  private showRoom(code: string): void {
    for (const phone of [...this.phones.values()]) if (phone.room === code) this.show(phone)
  }

  private showOne(device: string): void {
    const phone = this.phones.get(device)
    if (!phone) return
    this.shown.delete(phone)
    this.show(phone)
  }

  /** Everyone gets a fresh view, for example when the public address is known. */
  showAll(): void {
    for (const phone of [...this.phones.values()]) this.show(phone)
  }

  private schedule(room: Room): void {
    clearTimeout(this.alarms.get(room.code))
    this.alarms.delete(room.code)
    const now = this.o.now()
    const at = nextAlarm(room, now)
    if (at === null) return
    const alarm = setTimeout(() => this.dispatch(room.code, { type: 'alarm' }), Math.max(0, at - now) + 1)
    this.alarms.set(room.code, alarm)
  }

  private askModel(code: string, ask: AskOut): void {
    void this.o.ask(ask).then((data) => this.dispatch(code, { type: 'reply', ask: ask.id, data }))
  }
}

/** Where a mistake happened, without the message: that could hold what a player wrote. */
function where(error: Error): string {
  const lines = (error.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l))
  const place = lines.find((l) => l.includes('/games/')) ?? lines[0] ?? ''
  return `${error.name} ${place.trim()}`
}
