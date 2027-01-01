import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { HostCommand, Room } from '@urcade/engine'
import type { Lang } from '@urcade/sdk'
import type { Phone } from '../apps/hub/src/rooms.ts'
import { startHub, type Hub } from '../apps/hub/src/server.ts'
import { Store } from '../apps/hub/src/store.ts'
import { games } from '../games/index.ts'
import { startBots, type Bot } from '../packages/cli/src/bots.ts'

export { games }

export async function run(...command: string[]): Promise<void> {
  const p = Bun.spawn(command, { cwd: join(import.meta.dir, '..'), stdout: 'pipe', stderr: 'pipe' })
  if ((await p.exited) !== 0) throw new Error(`${command.join(' ')} failed:\n${await new Response(p.stdout).text()}${await new Response(p.stderr).text()}`)
}

/** A hub of its own with one room, for trying out a game. Nothing of it stays behind. */
export class TestTable {
  readonly hub: Hub
  readonly code: string
  readonly url: string
  readonly game: string
  bots: Bot[] = []
  /** Mistakes in the game's code that the hub wrote down. */
  readonly broke: string[] = []
  private readonly dir = mkdtempSync(join(tmpdir(), 'urcade-try-'))
  private readonly store: Store

  constructor(game: string, lang: Lang, port: number, o: { hidden?: readonly string[]; address?: string } = {}) {
    this.game = game
    this.store = new Store(join(this.dir, 'urcade.sqlite'))
    this.hub = startHub({
      port,
      hostname: process.env.HOST ?? '127.0.0.1',
      webDir: join(import.meta.dir, '../apps/web/dist'),
      store: this.store,
      games,
      hidden: o.hidden ?? [],
      address: () => o.address ?? null,
      log: (line) => this.broke.push(line),
    })
    this.url = `http://localhost:${this.hub.url.port}`
    this.code = this.hub.rooms.open(lang)!
  }

  get room(): Room {
    return this.hub.rooms.peek(this.code)!
  }

  async seatBots(count: number, pause: readonly [number, number]): Promise<void> {
    if (count > 0) this.bots = await startBots({ url: this.url, room: this.code, count, drop: 0, seed: 7 }, games, pause)
    const all = this.room.seats.length + count
    for (let i = 0; i < 100 && this.room.seats.filter((s) => s.connected).length < all; i++) await Bun.sleep(100)
  }

  /** A seat without a phone, for doing something in its name. */
  private as(device: string): Phone {
    return { device, room: this.code, send() {}, bye() {} }
  }

  host(command: HostCommand): void {
    const host = this.room.seats.find((s) => s.id === this.room.host)
    if (host?.device) this.hub.rooms.host(this.as(host.device), command)
  }

  start(options: Record<string, string> = {}): void {
    this.host({ do: 'choose', game: this.game, options })
    this.host({ do: 'start' })
  }

  move(device: string, move: string, input: unknown): void {
    this.hub.rooms.move(this.as(device), { id: crypto.randomUUID(), no: this.room.running?.phaseNo ?? 0, move, input })
  }

  async end(): Promise<void> {
    for (const b of this.bots) b.stop()
    await this.hub.stop()
    this.store.close()
    rmSync(this.dir, { recursive: true, force: true })
  }
}

export type Args = { game: string; flags: Record<string, string> }

/** `<game> --flag value -n 6` */
export function parse(argv: readonly string[], known: readonly string[], usage: string): Args {
  const flags: Record<string, string> = {}
  let game = ''
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (!a.startsWith('-')) game = a
    else if (known.includes(a) && argv[i + 1] !== undefined) flags[a.replace(/^-+/, '')] = argv[++i]!
    else stop(`I don't know "${a}".`, usage)
  }
  if (!game) stop('Which game?', usage)
  return { game, flags }
}

export function stop(why: string, usage = ''): never {
  console.error(`${why}${usage ? `\n\n${usage}` : ''}`)
  process.exit(2)
}

export const langOf = (flags: Record<string, string>): Lang => (flags.lang === 'en' ? 'en' : 'bg')
/** `--options talk=2,reveal=end` */
export const optionsOf = (flags: Record<string, string>) => Object.fromEntries((flags.options ?? '').split(',').filter(Boolean).map((o) => o.split('=') as [string, string]))
