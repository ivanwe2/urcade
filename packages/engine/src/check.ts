import { createRandom, seedFrom, type Game, type PlayerId, type Random } from '@urcade/sdk'
import { FallbackError, infoOf, viewerOf, whoMayMove } from './play.ts'
import { createRoom, GRACE_MS, type AskOut, type Room, type RoomEvent, type StepResult } from './room.ts'
import { nextAlarm, step, type Games } from './step.ts'
import { phoneView } from './view.ts'

const hints = {
  'clock-or-random': 'Rules may not use the clock, the network or their own randomness. Use ctx.random, and let the engine count the time with `seconds`.',
  crash: 'Play this seed again and follow the error. Think of players who leave, never answer, or are an odd number.',
  'never-ends': 'Some path through the phases never reaches ctx.finish(). Count rounds in the state.',
  'plain-json': 'State and views are saved and sent as JSON. Use plain objects, lists, numbers, strings, booleans and null.',
  'same-seed': 'Something outside the state is remembered between games, such as a variable at the top of the file. Keep everything in the state.',
  'reading-changes-state': 'view, twin, who and done may only read. Copy before you sort or change something.',
  'secret-move': 'Other players can see what someone chose before the phase ends. Take it out of the view, or say who may see it with `seenBy`.',
  'dealt-secret': 'This viewer can tell the real game from its twin, so their view holds something they must not know. Take it out of the view. If they may know it, keep it the same in `twin`.',
  'twin-is-the-same': '`twin` never changed anything, so the leak check proves nothing. Shuffle the secrets in it, or set `twin: null` when the game deals none.',
  'model-off': 'The game breaks when the model fails and the fallback is used. `live` is false then.',
  bot: 'The made-up players have to play the game, or the other checks prove nothing. Let `bot` return every move with a valid input.',
  guide: 'AI agents see only JSON. Say in English what the game is about, what is in the view, and what each move does.',
  options: 'Set `default` to one of the keys in `values`.',
  'bad-input': 'A move broke on input that its schema lets through. Make the schema stricter.',
} as const

export type CheckName = keyof typeof hints

type Model = 'on' | 'off' | 'silent' | 'garbage'

export type Problem = {
  check: CheckName
  message: string
  /** What to do about it. */
  hint: string
  /** Enough to play the same game again. */
  where: { seed: number; players: number; model: Model; phase: string | null }
}

export type CheckOptions = {
  /** Games to play. More find rarer mistakes. */
  games?: number
  /** Start here, to repeat a problem. */
  seed?: number
}

class Found extends Error {
  readonly check: CheckName
  constructor(check: CheckName, message: string) {
    super(message)
    this.check = check
  }
}

class Forbidden extends Error {}

/** Other players compared per move, at random. Over many games everyone gets a turn. */
const VIEWERS = 4
const MAX_STEPS = 20_000
const MAX_MS = 6 * 60 * 60_000

/** Plays many random games and gives back the first problem, or null. */
export function checkGame(game: Game, o: CheckOptions = {}): Problem | null {
  const first = o.seed ?? 1
  const [min, max] = game.players
  for (const [id, option] of Object.entries(game.options ?? {})) {
    if (Object.hasOwn(option.values, option.default)) continue
    return { check: 'options', message: `option "${id}" has no value "${option.default}", which is its default`, hint: hints.options, where: { seed: first, players: min, model: 'on', phase: null } }
  }

  const names = Object.values(game.phases as Record<string, { moves?: object }>).flatMap((p) => Object.keys(p.moves ?? {}))
  const silent = game.guide.play.trim() ? names.find((n) => !game.guide.moves[n]?.trim()) : ''
  if (silent !== undefined) {
    return { check: 'guide', message: silent ? `the guide says nothing about the move "${silent}"` : 'the guide is empty', hint: hints.guide, where: { seed: first, players: min, model: 'on', phase: null } }
  }

  const games = o.games ?? Number(globalThis.process?.env.CHECK_GAMES ?? 200)
  const seen = { twins: 0, changed: 0, moves: new Set<string>(), phases: new Set<string>() }
  const sizes = [min, max, Math.min(min + 1, max), ...Array.from({ length: max - min + 1 }, (_, i) => min + i)]

  for (let i = 0; i < games; i++) {
    const seed = first + i
    const players = sizes[i % sizes.length]!
    let where: Problem['where'] = { seed, players, model: 'on', phase: null }
    try {
      withoutClock(() => {
        const sim = (model: Model) => {
          const s = new Sim(game, seed, players, model, seen)
          where = s.where
          return s.play()
        }
        const once = sim('on')
        if (once !== sim('on')) throw new Found('same-seed', 'the same seed gave two different games')
        if (game.asks) sim((['off', 'silent', 'garbage'] as const)[i % 3]!)
      })
    } catch (e) {
      if (e instanceof Found) return { check: e.check, message: e.message, hint: hints[e.check], where }
      throw e
    }
  }

  const all = { seed: first, players: min, model: 'on' as const, phase: null }
  const missing = (message: string): Problem => ({ check: 'bot', message, hint: hints.bot, where: all })
  for (const [name, phase] of Object.entries(game.phases) as [string, { moves?: object }][]) {
    if (!seen.phases.has(name)) continue
    for (const move of Object.keys(phase.moves ?? {})) {
      if (!seen.moves.has(`${name}/${move}`)) return missing(`no made-up player ever did "${move}" in phase "${name}"`)
    }
  }
  if (game.twin && seen.twins > 0 && seen.changed === 0) {
    return { check: 'twin-is-the-same', message: `${seen.twins} twins were the same as the game`, hint: hints['twin-is-the-same'], where: all }
  }
  return null
}

/** A problem as text, for people and for agents. */
export function describeProblem(game: string, p: Problem): string {
  const { seed, players, model, phase } = p.where
  return `${game}: ${p.check}\n  ${p.message}\n  What to do: ${p.hint}\n  Again: seed ${seed}, ${players} players, model ${model}${phase ? `, phase "${phase}"` : ''}`
}

class Sim {
  readonly where: Problem['where']
  private readonly game: Game
  private readonly games: Games
  private readonly random: Random
  private readonly seen: { twins: number; changed: number; moves: Set<string>; phases: Set<string> }
  private room: Room
  private now = 1_700_000_000_000
  private moves = 0
  private readonly asks: AskOut[] = []
  /** Like the hub, for rooms that play again. */
  private used: string[] = []
  /** A running sum of everything that happened, to compare two plays of one seed. */
  private trace = 0

  constructor(game: Game, seed: number, players: number, model: Model, seen: Sim['seen']) {
    this.game = game
    this.games = { [game.id]: game }
    this.random = createRandom(seedFrom(seed * 7919))
    this.seen = seen
    this.where = { seed, players, model, phase: null }
    this.room = createRoom({ code: 'CHECK', lang: seed % 2 ? 'bg' : 'en', seed: seedFrom(seed), now: this.now })
  }

  play(): string {
    const { random, game } = this
    for (let i = 1; i <= this.where.players; i++) {
      this.send({ type: 'join', device: `d${i}`, name: `Player ${i}`, avatar: 'fox' })
    }
    const options = Object.fromEntries(Object.entries(game.options ?? {}).map(([id, opt]) => [id, random.pick(Object.keys(opt.values))]))
    this.send({ type: 'host', device: 'd1', command: { do: 'choose', game: game.id, options } })
    this.send({ type: 'host', device: 'd1', command: { do: 'start' } })
    this.untilTheEnd()
    // Some rooms play again, for games that remember something.
    if (this.where.seed % 4 === 0) {
      for (const s of this.room.seats) this.send({ type: 'connect', device: s.device! })
      const host = this.room.seats.find((s) => s.id === this.room.host)!.device!
      this.send({ type: 'host', device: host, command: { do: 'start' }, used: this.used })
      this.untilTheEnd()
    }
    const views = [null, ...this.room.seats.map((s) => s.device)].map((d) => phoneView(this.room, d, this.now, this.games))
    return JSON.stringify([this.trace, this.room, views])
  }

  private untilTheEnd(): void {
    const { random } = this
    const started = this.now

    for (let steps = 0; this.room.running; steps++) {
      if (steps > MAX_STEPS || this.now - started > MAX_MS) throw new Found('never-ends', `still running after ${steps} steps and ${Math.round((this.now - started) / 60_000)} minutes of game time`)
      this.look()
      if (this.answerModel()) continue
      if (random.next() < 0.01) this.trouble()
      else if (!this.someoneMoves()) {
        const at = nextAlarm(this.room, this.now)
        if (at === null) throw new Found('never-ends', 'nothing left to wait for')
        this.now = Math.max(at, this.now + 1)
        this.send({ type: 'alarm' })
      }
    }
  }

  private send(event: RoomEvent): StepResult {
    const result = step(this.room, event, this.now, this.games)
    if (result.error) this.crashed(result.error, event)
    this.room = result.room
    this.asks.push(...result.asks)
    const ids = result.used?.ids ?? []
    this.used = [...this.used.filter((id) => !ids.includes(id)), ...new Set(ids)]
    const forgotten = notJson(this.room.memory, 'memory')
    if (forgotten) throw new Found('plain-json', forgotten)
    this.where.phase = this.room.running?.phase ?? this.where.phase
    if (this.room.running) {
      this.seen.phases.add(this.room.running.phase)
      const odd = notJson(this.room.running.state, 'state')
      if (odd) throw new Found('plain-json', odd)
      this.note(JSON.stringify(this.room.running.state))
    }
    return result
  }

  private note(text: string): void {
    for (let i = 0; i < text.length; i++) this.trace = (Math.imul(this.trace, 31) + text.charCodeAt(i)) | 0
  }

  private crashed(error: Error, event: RoomEvent): never {
    if (error instanceof Forbidden || error.cause instanceof Forbidden) throw new Found('clock-or-random', error.message)
    if (error instanceof FallbackError) throw new Found('model-off', error.message)
    const at = error.stack?.split('\n').find((l) => /game\.ts/.test(l))?.trim()
    throw new Found('crash', `${error.message} (during "${event.type}"${at ? `, ${at}` : ''})`)
  }

  /** Calls something of the game that may only read. */
  private read<T>(name: string, state: unknown, run: () => T): T {
    const before = JSON.stringify(state)
    let result: T
    try {
      result = run()
    } catch (e) {
      if (e instanceof Forbidden) throw new Found('clock-or-random', e.message)
      throw new Found('crash', `${e instanceof Error ? e.message : e} (in ${name})`)
    }
    if (JSON.stringify(state) !== before) throw new Found('reading-changes-state', `${name} changed the state`)
    return result
  }

  private look(): void {
    const running = this.room.running!
    const { game, random, room } = this
    const viewer = random.pick([null, ...running.players])
    const view = this.read('view', running.state, () => game.view(running.state, viewerOf(room, running, viewer)))
    const odd = notJson(view, 'view')
    if (odd) throw new Found('plain-json', odd)
    if (!game.twin || random.next() > 0.3) return

    const twin = this.read('twin', running.state, () => game.twin!(structuredClone(running.state), viewerOf(room, running, viewer), random))
    this.seen.twins++
    if (JSON.stringify(twin) === JSON.stringify(running.state)) return
    this.seen.changed++
    const other: Room = { ...room, running: { ...running, state: twin } }
    const leak = this.difference(room, other, viewer)
    if (leak) throw new Found('dealt-secret', `${viewer ?? 'someone who only watches'} can see a secret: ${leak}`)
  }

  private difference(a: Room, b: Room, viewer: PlayerId | null): string | null {
    const device = viewer && a.seats.find((s) => s.id === viewer)!.device
    const [one, two] = [a, b].map((room) => {
      const { play, ...rest } = phoneView(room, device, this.now, this.games)
      const { view, ...phase } = play!
      return { view, phase, rest }
    })
    return firstDifference(one!.view, two!.view, 'view') ?? firstDifference(one!.phase, two!.phase, 'phase') ?? firstDifference(one!.rest, two!.rest, 'room')
  }

  private botMove(player: PlayerId, random: Random) {
    const running = this.room.running!
    const viewer = viewerOf(this.room, running, player)
    const view = this.read('view', running.state, () => this.game.view(running.state, viewer))
    return this.read('bot', running.state, () => this.game.bot(view, { ...viewer, random }))
  }

  private someoneMoves(): boolean {
    const { room, random, game } = this
    const running = room.running!
    const may = this.read('who', running.state, () => whoMayMove(game, room, running))
    const ready = room.seats.filter((s) => s.connected && !running.moved.includes(s.id) && may.includes(s.id))
    if (ready.length === 0 || random.next() < 0.03) return false
    const seat = random.pick(ready)
    const choice = this.botMove(seat.id, random)
    if (!choice) return false
    const event = (move: string, input: unknown): RoomEvent => ({
      type: 'move', device: seat.device!, id: `m${this.moves++}`, phaseNo: running.phaseNo, move, input,
    })

    if (random.next() < 0.05) {
      const result = step(room, event(choice.move, garbage(random)), this.now, this.games)
      if (result.error instanceof Forbidden) throw new Found('clock-or-random', result.error.message)
      if (result.error) throw new Found('bad-input', `"${choice.move}" broke: ${result.error.message}`)
    }

    const chosen = event(choice.move, choice.input)
    const before = this.room
    const result = this.send(chosen)
    if (result.refused) {
      if (result.refused === 'bad-input' || result.refused === 'not-now') {
        throw new Found('bot', `bot's move "${choice.move}" was refused: ${result.refused}`)
      }
      // The game itself said no, for example to a target that isn't allowed. Time goes on.
      this.now += 1000
      return true
    }
    this.seen.moves.add(`${running.phase}/${choice.move}`)
    this.note(`${seat.id} ${choice.move}`)
    if (random.next() < 0.3) this.compare(before, this.room, seat.id, choice.move, choice.input, event)
    this.now += random.int(100, 3000)
    if (nextAlarm(this.room, this.now)! <= this.now) this.send({ type: 'alarm' })
    return true
  }

  /** The same moment with another choice: nobody else may see a difference. */
  private compare(before: Room, after: Room, player: PlayerId, move: string, input: unknown, event: (move: string, input: unknown) => RoomEvent): void {
    const running = before.running!
    const spec = (this.game.phases as Record<string, { moves: Record<string, { seenBy?: unknown }> }>)[running.phase]!.moves[move]!
    if (spec.seenBy === 'all' || after.running?.phaseNo !== running.phaseNo) return
    const fork = createRandom(seedFrom(this.random.int(1, 1_000_000)))
    const viewer = viewerOf(before, running, player)
    const view = this.game.view(running.state, viewer)
    for (let tries = 0; tries < 4; tries++) {
      const choice = this.game.bot(view, { ...viewer, random: fork })
      if (choice?.move !== move) continue
      const other = step(before, event(move, choice.input), this.now, this.games)
      if (other.refused || other.error || other.room.running?.phaseNo !== running.phaseNo) continue
      if (JSON.stringify(choice.input) === JSON.stringify(input)) continue
      const allowed = typeof spec.seenBy === 'function' ? spec.seenBy(structuredClone(running.state), player, infoOf(before, running)) : []
      const others = running.players.filter((id) => id !== player && !allowed.includes(id))
      for (const id of [null, ...fork.shuffle(others).slice(0, VIEWERS)]) {
        const leak = this.difference(after, other.room, id)
        if (leak) throw new Found('secret-move', `${id ?? 'someone who only watches'} can see what ${player} chose with "${move}": ${leak}`)
      }
      return
    }
  }

  private answerModel(): boolean {
    const ask = this.asks.shift()
    if (!ask) return false
    if (!this.room.running?.asks.some((a) => a.id === ask.id)) return true
    this.now += this.random.int(10, 900)
    const pending = this.room.running.asks.find((a) => a.id === ask.id)!
    const { model } = this.where
    if (model === 'silent') return true
    const data = model === 'on' ? pending.fallback : model === 'off' ? null : garbage(this.random)
    this.send({ type: 'reply', ask: ask.id, data })
    return true
  }

  /** Someone's phone locks, for a moment or for good, or the hub starts again. */
  private trouble(): void {
    const { random, room, game } = this
    // Someone comes late. A game that lets people in has to cope with that at any time.
    const letsIn = Object.values(game.phases as Record<string, { letIn?: boolean }>).some((p) => p.letIn)
    if (letsIn && room.seats.length < game.players[1] && random.next() < 0.5) {
      const n = room.seats.length + 1
      this.send({ type: 'join', device: `d${n}`, name: `Late ${n}`, avatar: 'fox' })
      return
    }
    if (random.next() < 0.2) {
      const aliveAt = this.now
      this.now += 5000
      this.asks.length = 0
      this.send({ type: 'restart', aliveAt })
      for (const s of room.seats) if (!s.gone) this.send({ type: 'connect', device: s.device! })
      return
    }
    const seat = random.pick(room.seats)
    if (!seat.connected) return void this.send({ type: 'connect', device: seat.device! })
    if (room.seats.filter((s) => s.connected).length < 2) return
    this.send({ type: 'disconnect', device: seat.device! })
    if (random.next() < 0.5) return
    this.now += GRACE_MS
    this.send({ type: 'alarm' })
  }
}

function garbage(random: Random): unknown {
  return structuredClone(
    random.pick<unknown>([null, 0, -1, 1e9, 1.5, '', 'x'.repeat(5000), true, [], {}, { n: null }, { text: 5 }, { target: 'p99' }, { target: '__proto__' }, [[[]]]]),
  )
}

/** Where a value isn't plain JSON, or null. */
function notJson(value: unknown, path: string): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return null
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} is ${value}`
  if (typeof value !== 'object') return `${path} is ${typeof value}`
  const proto = Object.getPrototypeOf(value)
  if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) return `${path} is a ${proto.constructor?.name ?? 'class'}`
  for (const [key, item] of Object.entries(value)) {
    const odd = notJson(item, `${path}.${key}`)
    if (odd) return odd
  }
  return null
}

function firstDifference(a: unknown, b: unknown, path: string): string | null {
  if (Object.is(a, b)) return null
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return path
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    const found = firstDifference((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`)
    if (found) return found
  }
  // The same content in another order can give something away too.
  return Object.keys(a).join() === Object.keys(b).join() ? null : `${path} (the order)`
}

/** Runs something while the clock, the network and outside randomness throw. */
function withoutClock(run: () => void): void {
  const g = globalThis as unknown as Record<string, unknown>
  const no = (what: string) => () => {
    throw new Forbidden(`uses ${what}`)
  }
  const saved = { Date: g.Date, fetch: g.fetch, setTimeout: g.setTimeout, setInterval: g.setInterval, queueMicrotask: g.queueMicrotask }
  const mathRandom = Math.random
  const { getRandomValues, randomUUID } = crypto
  const performanceNow = performance.now
  try {
    g.Date = new Proxy(saved.Date as DateConstructor, {
      construct(target, args) {
        return args.length ? Reflect.construct(target, args) : no('new Date()')()
      },
      apply: no('Date()'),
      get: (target, key) => (key === 'now' ? no('Date.now()') : Reflect.get(target, key)),
    })
    for (const name of ['fetch', 'setTimeout', 'setInterval', 'queueMicrotask']) g[name] = no(`${name}()`)
    Math.random = no('Math.random()')
    crypto.getRandomValues = no('crypto.getRandomValues()')
    crypto.randomUUID = no('crypto.randomUUID()')
    performance.now = no('performance.now()')
    run()
  } finally {
    Object.assign(g, saved)
    Math.random = mathRandom
    crypto.getRandomValues = getRandomValues
    crypto.randomUUID = randomUUID
    performance.now = performanceNow
  }
}
