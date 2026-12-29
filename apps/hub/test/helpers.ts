import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ClientMessage, PhoneView, ServerMessage } from '@urcade/engine'
import { games } from '../../../games/index.ts'
import { startHub, type Hub, type HubOptions } from '../src/server.ts'
import { Store } from '../src/store.ts'

/** A hub on a free port with its own folder, and phones that talk to it like browsers do. */
export class World {
  readonly dir = mkdtempSync(join(tmpdir(), 'urcade-'))
  readonly log: string[] = []
  readonly phones: TestPhone[] = []
  hub!: Hub
  store!: Store
  private readonly extra: Partial<HubOptions>

  constructor(extra: Partial<HubOptions> = {}) {
    this.extra = extra
    mkdirSync(join(this.dir, 'web'))
    writeFileSync(join(this.dir, 'web/index.html'), '<!doctype html><title>Urcade</title>')
    this.start()
  }

  start(port = 0): void {
    this.store = new Store(join(this.dir, 'test.sqlite'))
    this.hub = startHub({ port, webDir: join(this.dir, 'web'), store: this.store, games, log: (l) => this.log.push(l), ...this.extra })
  }

  async stop(): Promise<void> {
    await this.hub.stop()
    this.store.close()
  }

  private ended = false
  async end(): Promise<void> {
    if (this.ended) return
    this.ended = true
    await this.stop()
    rmSync(this.dir, { recursive: true })
  }

  /** `at` when it doesn't come in through the front door. */
  async phone(name = 'phone', at?: string): Promise<TestPhone> {
    const p = new TestPhone(this, name, at)
    await p.hello()
    this.phones.push(p)
    return p
  }

  async admin(): Promise<TestPhone> {
    const p = await this.phone('admin')
    const res = await p.post('/api/admin/claim', { key: this.hub.admins.newLink(Date.now()) })
    if (res.status !== 200) throw new Error(`claim: ${res.status}`)
    return p
  }

  /** A room with this many people in it. The first one is the admin and the host. */
  async party(size: number): Promise<{ code: string; people: TestPhone[] }> {
    const admin = await this.admin()
    const { room } = (await (await admin.post('/api/admin', { do: 'open', lang: 'en' })).json()) as { room: string }
    const people = [admin, ...(await Promise.all(Array.from({ length: size - 1 }, (_, i) => this.phone(`guest${i + 1}`))))]
    for (const p of people) {
      await p.open()
      p.send({ t: 'enter', room })
      p.send({ t: 'join', name: p.name, avatar: 'fox' })
      await p.until((v) => v.you !== null)
    }
    return { code: room, people }
  }
}

export class TestPhone {
  readonly name: string
  readonly got: ServerMessage[] = []
  cookie = ''
  ws: WebSocket | null = null
  closed: { code: number; reason: string } | null = null
  private readonly world: World
  private readonly at: string | undefined
  private waiting: (() => void)[] = []

  constructor(world: World, name: string, at?: string) {
    this.world = world
    this.name = name
    this.at = at
  }

  get origin(): string {
    return this.at ?? this.world.hub.url.origin
  }

  headers(extra: Record<string, string> = {}): Record<string, string> {
    return { origin: this.origin, 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}), ...extra }
  }

  async post(path: string, body: unknown = {}, extra: Record<string, string> = {}): Promise<Response> {
    return fetch(this.origin + path, { method: 'POST', body: JSON.stringify(body), headers: this.headers(extra) })
  }

  async hello(): Promise<Response> {
    const res = await this.post('/api/hello')
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }

  async open(extra: Record<string, string> = {}): Promise<this> {
    this.closed = null
    const ws = new WebSocket(`${this.origin.replace('http', 'ws')}/ws`, { headers: this.headers(extra) } as unknown as string[])
    this.ws = ws
    ws.onmessage = (e) => {
      this.got.push(JSON.parse(String(e.data)))
      for (const f of this.waiting.splice(0)) f()
    }
    ws.onclose = (e) => {
      if (this.ws === ws) this.closed = { code: e.code, reason: e.reason }
      for (const f of this.waiting.splice(0)) f()
    }
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve()
      ws.onerror = () => reject(new Error('refused'))
    })
    return this
  }

  send(message: ClientMessage | Record<string, unknown>): void {
    this.ws!.send(JSON.stringify(message))
  }

  get view(): PhoneView | null {
    const last = this.got.findLast((m) => m.t === 'room')
    return last?.t === 'room' ? last.view : null
  }

  /** Waits for a message, or a state of the room. */
  private async wait<T>(find: () => T | undefined | false | null, what: string): Promise<T> {
    const deadline = Date.now() + 3000
    for (;;) {
      const found = find()
      if (found) return found
      if (Date.now() > deadline) throw new Error(`${this.name} waited for ${what} in vain. Last: ${JSON.stringify(this.got.at(-1))?.slice(0, 300)}`)
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 50)
        this.waiting.push(() => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
  }

  until(ok: (view: PhoneView) => boolean): Promise<PhoneView> {
    return this.wait(() => (this.view && ok(this.view) ? this.view : null), 'a view')
  }

  /** The next message of a kind that hasn't been read yet. */
  next<T extends ServerMessage['t']>(t: T): Promise<Extract<ServerMessage, { t: T }>> {
    return this.wait(() => {
      const i = this.got.findIndex((m) => m.t === t)
      return i >= 0 ? (this.got.splice(i, 1)[0] as Extract<ServerMessage, { t: T }>) : null
    }, `"${t}"`)
  }

  async gone(): Promise<{ code: number; reason: string }> {
    return this.wait(() => this.closed, 'the connection to close')
  }

  private moves = 0
  move(move: string, input: unknown): void {
    this.send({ t: 'move', id: `${this.name}-${this.moves++}`, no: this.view!.play!.phaseNo, move, input })
  }
}
