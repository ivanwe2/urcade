import type { ClientMessage, HostCommand, PhoneView, ServerMessage } from '@urcade/engine'

/** How things are between this phone and the hub. */
export type Link =
  /** No answer yet, or trying again. */
  | 'connecting'
  | 'open'
  /** Another tab of this browser is playing. */
  | 'replaced'
  /** Someone else has this seat now, or the host said goodbye, or the room is over. */
  | 'moved'
  | 'removed'
  | 'closed'
  | 'no-room'

export type RoomState = {
  link: Link
  view: PhoneView | null
  /** When `view` came, for the countdown. */
  viewAt: number
  address: string | null
  /** There will be one, but phones can't use it yet. */
  waiting: boolean
  /** The last thing that was refused, with a number so the same one can show twice. */
  refused: { code: string; n: number } | null
  handover: { seat: string; code: string; until: number } | null
  /** The secret part of the address for an AI agent. */
  invite: string | null
}

/** What the connection needs from the browser. Tests bring their own. */
export type Env = {
  /** Gets the device cookie. Resolves to the version of the page that the hub has. */
  hello(): Promise<{ build: string }>
  open(): SocketLike
  now(): number
  setTimeout(f: () => void, ms: number): unknown
  clearTimeout(id: unknown): void
  reload(): void
  newId(): string
}

export type SocketLike = {
  readyState: number
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onclose: (() => void) | null
  onmessage: ((e: { data: unknown }) => void) | null
}

const CONNECT_MS = 4000
const PING_MS = 5000
const SILENT_MS = 9000
const PAUSES = [300, 600, 1200, 2500, 5000]

type PendingMove = Extract<ClientMessage, { t: 'move' }>

/**
 * One phone in one room. It gets back in by itself after a locked screen, a change of network
 * or a restart of the hub, and sends again what may have been lost.
 */
export class Connection {
  state: RoomState = { link: 'connecting', view: null, viewAt: 0, address: null, waiting: false, refused: null, handover: null, invite: null }
  private readonly env: Env
  private readonly room: string
  private readonly listeners = new Set<() => void>()
  private socket: SocketLike | null = null
  private timer: unknown
  private pinger: unknown
  private tries = 0
  private heardAt = 0
  private build: string | null = null
  private stopped = false
  private attempt = 0
  /** Moves the hub hasn't answered yet. They have an id, so sending one twice is safe. */
  private pending: PendingMove[] = []

  constructor(room: string, env: Env) {
    this.room = room
    this.env = env
  }

  subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f)
    return () => this.listeners.delete(f)
  }

  snapshot = (): RoomState => this.state

  private set(change: Partial<RoomState>): void {
    this.state = { ...this.state, ...change }
    for (const f of this.listeners) f()
  }

  start(): void {
    this.stopped = false
    void this.connect()
  }

  stop(): void {
    this.stopped = true
    this.drop()
  }

  /** The page is visible again, or the network is back. Old sockets lie, so this one isn't trusted. */
  wake(): void {
    if (this.stopped || this.isOver) return
    this.tries = 0
    void this.connect()
  }

  /** "Continue here", after another tab took over. */
  takeOver(): void {
    this.set({ link: 'connecting' })
    this.wake()
  }

  private get isOver(): boolean {
    return !['connecting', 'open'].includes(this.state.link)
  }

  private drop(): void {
    this.attempt++
    this.env.clearTimeout(this.timer)
    this.env.clearTimeout(this.pinger)
    if (!this.socket) return
    const old = this.socket
    this.socket = null
    old.onopen = old.onclose = old.onmessage = null
    try {
      old.close()
    } catch {
      // It was never open.
    }
  }

  private async connect(): Promise<void> {
    this.drop()
    const mine = this.attempt
    this.set({ link: 'connecting' })
    // iPhones can leave a new socket hanging after they wake up, without any event.
    this.timer = this.env.setTimeout(() => this.again(mine), CONNECT_MS)
    let build: string
    try {
      ;({ build } = await this.env.hello())
    } catch {
      if (mine === this.attempt) this.again(mine)
      return
    }
    if (mine !== this.attempt || this.stopped) return
    if (this.build !== null && this.build !== build) return this.env.reload()
    this.build = build

    const socket = this.env.open()
    this.socket = socket
    socket.onopen = () => {
      if (mine !== this.attempt) return
      this.env.clearTimeout(this.timer)
      this.heardAt = this.env.now()
      this.raw({ t: 'enter', room: this.room })
      this.ping()
    }
    socket.onclose = () => this.again(mine)
    socket.onmessage = (e) => {
      if (mine !== this.attempt) return
      this.heardAt = this.env.now()
      this.receive(JSON.parse(String(e.data)) as ServerMessage)
    }
  }

  private again(attempt: number): void {
    if (attempt !== this.attempt || this.stopped || this.isOver) return
    this.drop()
    this.set({ link: 'connecting' })
    const pause = PAUSES[Math.min(this.tries++, PAUSES.length - 1)]!
    this.timer = this.env.setTimeout(() => void this.connect(), pause)
  }

  private ping(): void {
    const mine = this.attempt
    this.pinger = this.env.setTimeout(() => {
      if (mine !== this.attempt) return
      if (this.env.now() - this.heardAt > SILENT_MS) return this.again(mine)
      this.raw({ t: 'ping' })
      this.ping()
    }, PING_MS)
  }

  private raw(message: ClientMessage): boolean {
    if (this.socket?.readyState !== 1) return false
    this.socket.send(JSON.stringify(message))
    return true
  }

  private receive(m: ServerMessage): void {
    switch (m.t) {
      case 'room': {
        const first = this.state.link !== 'open'
        this.tries = 0
        this.set({ link: 'open', view: m.view, viewAt: this.env.now(), address: m.address, waiting: m.waiting })
        if (first) for (const move of this.pending) this.raw(move)
        return
      }
      case 'ok':
        this.pending = this.pending.filter((p) => p.id !== m.id)
        return
      case 'no':
        this.pending = this.pending.filter((p) => p.id !== m.id)
        if (m.code === 'no-room' && !this.state.view) {
          this.set({ link: 'no-room' })
          return this.drop()
        }
        return this.set({ refused: { code: m.code, n: (this.state.refused?.n ?? 0) + 1 } })
      case 'handover':
        return this.set({ handover: { seat: m.seat, code: m.code, until: m.until } })
      case 'invite':
        return this.set({ invite: m.key })
      case 'bye':
        this.set({ link: m.why })
        return this.drop()
      case 'pong':
        return
    }
  }

  // What the person does

  join(name: string, avatar: string): void {
    this.raw({ t: 'join', name, avatar })
  }

  move(move: string, input: unknown): void {
    const no = this.state.view?.play?.phaseNo
    if (no === undefined) return
    const message: PendingMove = { t: 'move', id: this.env.newId(), no, move, input }
    this.pending = [...this.pending.slice(-9), message]
    if (this.state.link === 'open') this.raw(message)
  }

  host(command: HostCommand): void {
    this.raw({ t: 'host', command })
  }

  wish(game: string | null): void {
    this.raw({ t: 'wish', game })
  }

  askHandover(seat: string): void {
    this.raw({ t: 'handover', seat })
  }

  closeHandover(): void {
    this.set({ handover: null })
  }

  invite(): void {
    this.raw({ t: 'invite' })
  }

  closeInvite(): void {
    this.set({ invite: null })
  }

  claim(code: string): void {
    this.raw({ t: 'claim', code })
  }
}
