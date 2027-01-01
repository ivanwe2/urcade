import type { ClientMessage, PhoneView, ServerMessage } from '@urcade/engine'
import { createRandom, seedFrom, type Game, type Random } from '@urcade/sdk'

export type BotsArgs = { url: string; room: string; count: number; drop: number; seed: number }

/** `urcade bots --url URL --room CODE [-n N] [--drop P] [--seed S]` */
export function parseBots(args: string[]): BotsArgs | string {
  const out: BotsArgs = { url: 'http://localhost:8080', room: '', count: 5, drop: 0, seed: 1 }
  for (let i = 0; i < args.length; i += 2) {
    const [name, value] = [args[i]!, args[i + 1]]
    if (value === undefined) return `${name} needs a value`
    if (name === '--url') {
      if (!URL.canParse(value) || !/^https?:/.test(value)) return `${value} is not a web address`
      out.url = new URL(value).origin
    } else if (name === '--room') out.room = value.toUpperCase()
    else if (name === '-n' || name === '--seed') {
      const n = Number(value)
      if (!Number.isInteger(n) || n < 1 || (name === '-n' && n > 24)) return `${name} needs a whole number${name === '-n' ? ' from 1 to 24' : ''}`
      out[name === '-n' ? 'count' : 'seed'] = n
    } else if (name === '--drop') {
      const p = Number(value)
      if (!(p >= 0 && p <= 1)) return '--drop needs a number from 0 to 1'
      out.drop = p
    } else return `there is no ${name}`
  }
  return out.room ? out : '--room is missing'
}

export type BotOptions = {
  url: string
  room: string
  name: string
  avatar: string
  seed: number
  games: Readonly<Record<string, Game>>
  /** How often it loses its connection when a phase begins, from 0 to 1. */
  drop?: number
  /** Another name, for when somebody has this one. */
  otherName?: (tries: number) => string
  /** How long it thinks, in milliseconds. */
  pause?: readonly [number, number]
}

/** A made-up player. It gets in and plays the way a phone does, over the network. */
export class Bot {
  name: string
  view: PhoneView | null = null
  /** Refusals by code. A few are normal: a tap that came too late, for example. */
  readonly refused: Record<string, number> = {}
  readonly done: Promise<string>
  private finish!: (why: string) => void
  private readonly o: BotOptions
  private readonly random: Random
  private cookie = ''
  private ws: WebSocket | null = null
  private pinger: ReturnType<typeof setInterval> | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  /** The phase it has planned a move for, or was dropped in. */
  private planned = 0
  private dropped = 0
  private moves = 0
  private over = false
  private tries = 0

  constructor(o: BotOptions) {
    this.o = o
    this.name = o.name
    this.random = createRandom(seedFrom(o.seed))
    this.done = new Promise((resolve) => (this.finish = resolve))
  }

  async start(): Promise<void> {
    await this.hello()
    this.connect()
  }

  stop(why = 'stopped'): void {
    if (this.over) return
    this.over = true
    clearInterval(this.pinger)
    clearTimeout(this.timer)
    this.ws?.close()
    this.finish(why)
  }

  private headers(): Record<string, string> {
    return { origin: this.o.url, 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}) }
  }

  private async hello(): Promise<void> {
    const res = await fetch(`${this.o.url}/api/hello`, { method: 'POST', body: '{}', headers: this.headers() })
    if (!res.ok) throw new Error(`the server said ${res.status}`)
    this.cookie = res.headers.get('set-cookie')?.split(';')[0] ?? this.cookie
  }

  private connect(): void {
    if (this.over) return
    const ws = new WebSocket(`${this.o.url.replace(/^http/, 'ws')}/ws`, { headers: this.headers() } as unknown as string[])
    this.ws = ws
    ws.onopen = () => {
      this.send({ t: 'enter', room: this.o.room })
      clearInterval(this.pinger)
      this.pinger = setInterval(() => this.send({ t: 'ping' }), 5000)
    }
    ws.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMessage)
    ws.onclose = () => {
      if (this.ws === ws && !this.over) setTimeout(() => this.connect(), 300)
    }
  }

  private send(m: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m))
  }

  private join(): void {
    this.send({ t: 'join', name: this.name, avatar: this.o.avatar })
  }

  private receive(m: ServerMessage): void {
    if (m.t === 'bye' && m.why !== 'replaced') return this.stop(m.why)
    if (m.t === 'no') {
      if (m.code === 'name-taken' && this.o.otherName && this.tries < 24) {
        this.name = this.o.otherName(++this.tries)
        return this.join()
      }
      if (m.code === 'no-room' || (m.id === undefined && this.view?.you === null)) return this.stop(m.code)
      this.refused[m.code] = (this.refused[m.code] ?? 0) + 1
      // The game said no, for example to a target it doesn't allow. Think again.
      this.planned = 0
      return this.plan()
    }
    if (m.t !== 'room') return
    const first = this.view === null
    this.view = m.view
    if (m.view.you === null) {
      if (first) this.join()
      return
    }
    const phase = m.view.play?.phaseNo ?? 0
    if (phase !== this.dropped) {
      this.dropped = phase
      if (this.random.next() < (this.o.drop ?? 0)) return this.ws?.close()
    }
    this.plan()
  }

  private get turn() {
    const play = this.view?.play
    return play && play.may && play.ticking && !play.moved.includes(this.view!.you!) ? play : null
  }

  private plan(): void {
    const play = this.turn
    if (!play || this.planned === play.phaseNo) return
    this.planned = play.phaseNo
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.act(play.phaseNo), this.random.int(...(this.o.pause ?? [400, 4000])))
  }

  private act(phaseNo: number): void {
    const play = this.turn
    const view = this.view!
    if (!play || play.phaseNo !== phaseNo) {
      this.planned = 0
      return
    }
    const choice = this.o.games[play.game]?.bot(play.view, {
      players: view.people.map(({ id, name }) => ({ id, name })),
      present: view.people.filter((p) => p.here !== 'gone').map((p) => p.id),
      moved: play.moved,
      phase: play.phase,
      lang: view.lang,
      options: play.options,
      player: view.you,
      random: this.random,
    })
    if (choice) this.send({ t: 'move', id: `${view.you}-${this.o.seed}-${this.moves++}`, no: phaseNo, ...choice })
  }
}

const AVATARS = ['fox', 'bear', 'owl', 'cat', 'frog', 'panda', 'lion', 'tiger', 'koala', 'monkey', 'pig', 'rabbit']

export async function startBots(a: BotsArgs, games: Readonly<Record<string, Game>>, pause?: readonly [number, number]): Promise<Bot[]> {
  const bots = Array.from({ length: a.count }, (_, i) =>
    new Bot({ ...a, games, name: `Bot ${i + 1}`, otherName: (tries) => `Bot ${i + 1 + tries * a.count}`, avatar: AVATARS[i % AVATARS.length]!, seed: a.seed * 1000 + i, ...(pause ? { pause } : {}) }),
  )
  await Promise.all(bots.map((b) => b.start()))
  return bots
}
