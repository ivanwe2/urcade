import { createRandom, Refused, z, type Ctx, type Game, type Info, type Phase, type PlayerId, type Seed, type Viewer } from '@urcade/sdk'
import type { AskOut, Results, Room, Running } from './room.ts'
import { eveningPoints, makeBoard, placesOf } from './scores.ts'

/** A mistake in a game's code, not something a player did. */
export class GameError extends Error {}

/** The game broke while it used the fallback of a request to the model. */
export class FallbackError extends GameError {}

type AnyPhase = Phase<unknown, Record<string, unknown>>

/** More changes of phase than this without any time passing is a loop. */
const MAX_JUMPS = 100
/** Longer than any line somebody would read out loud. */
const MAX_SAY = 700
/** It outlives the room, so it must not be able to hold what somebody wrote. */
const USED_ID = /^[a-z0-9-]{1,40}$/

export function gameTime(room: Room, now: number): number {
  return room.clock.passed + (room.clock.since === null ? 0 : Math.max(0, now - room.clock.since))
}

export function phaseOf(game: Game, name: string): AnyPhase {
  const phase = Object.hasOwn(game.phases, name) ? (game.phases as Record<string, AnyPhase>)[name] : undefined
  if (!phase) throw new GameError(`${game.id} has no phase "${name}"`)
  return phase
}

export function infoOf(room: Room, running: Running): Info {
  return {
    players: running.players.map((id) => ({ id, name: room.seats.find((s) => s.id === id)?.name ?? '?' })),
    present: running.players.filter((id) => room.seats.some((s) => s.id === id && !s.gone)),
    moved: running.moved,
    phase: running.phase,
    lang: room.lang,
    options: running.options,
  }
}

export function viewerOf(room: Room, running: Running, player: PlayerId | null): Viewer {
  return { ...infoOf(room, running), player: player && running.players.includes(player) ? player : null }
}

export function whoMayMove(game: Game, room: Room, running: Running): readonly PlayerId[] {
  const phase = phaseOf(game, running.phase)
  if (!phase.moves) return []
  return phase.who ? phase.who(running.state, infoOf(room, running)) : running.players
}

/** Runs one game inside a room that the caller may change. */
export class Play {
  readonly asks: AskOut[] = []
  readonly used: string[] = []
  readonly game: Game
  readonly room: Room
  readonly now: number
  private finished: { winners: readonly PlayerId[] | null } | null = null

  constructor(game: Game, room: Room, now: number) {
    this.game = game
    this.room = room
    this.now = now
  }

  private get running(): Running {
    const running = this.room.running
    if (!running) throw new GameError('no game is running')
    return running
  }

  private get time(): number {
    return gameTime(this.room, this.now)
  }

  private ctx(): Ctx {
    const { running, room } = this
    const known = (player: PlayerId) => {
      if (!running.players.includes(player)) throw new GameError(`"${player}" isn't in this game`)
    }
    return {
      ...infoOf(room, running),
      random: createRandom(running.seed),
      elapsed: this.time - running.startedAt,
      say: (text) => {
        running.say = text === null ? null : String(text).slice(0, MAX_SAY)
      },
      score: (player, points, reason) => {
        known(player)
        if (!Number.isInteger(points)) throw new GameError(`${points} is not a whole number of points`)
        running.scores[player] = (running.scores[player] ?? 0) + points
        running.gains.push({ player, points, reason })
      },
      award: (player, award) => {
        known(player)
        running.awards.push({ player, award })
      },
      ask: (name, request) => {
        const ask = this.game.asks?.[name]
        if (!ask) throw new GameError(`${this.game.id} has no ask "${name}"`)
        if (!ask.shape.safeParse(request.fallback).success) throw new GameError(`the fallback of ask "${name}" doesn't fit its shape`)
        const pending = {
          id: room.nextAsk++,
          name,
          tag: request.tag ?? null,
          system: request.system,
          input: request.input,
          fallback: request.fallback,
          attempt: 1 as const,
          deadline: this.time + request.seconds * 1000,
        }
        running.asks.push(pending)
        this.asks.push(this.askOut(pending))
      },
      memory: structuredClone(room.memory[this.game.id] ?? null),
      remember: (value) => {
        room.memory[this.game.id] = structuredClone(value)
      },
      get used() {
        return [...(running.used ?? [])]
      },
      use: (...ids) => {
        const odd = ids.find((id) => typeof id !== 'string' || !USED_ID.test(id))
        if (odd !== undefined) throw new GameError('ctx.use takes ids from your own lists: small letters, digits and "-", 40 at most')
        running.used = [...(running.used ?? []).filter((id) => !ids.includes(id)), ...new Set(ids)]
        this.used.push(...ids)
      },
      finish: (result) => {
        result?.winners.forEach(known)
        this.finished = { winners: result?.winners ?? null }
      },
    }
  }

  /** One number for a game's own seed, from the room's. */
  draw(): number {
    return createRandom(this.room.seed).int(0, 0xffffffff) | 0
  }

  askOut(ask: Running['asks'][number]): AskOut {
    const shape = this.game.asks![ask.name]!.shape
    return { id: ask.id, system: ask.system, input: ask.input, schema: z.toJSONSchema(shape), ms: Math.max(0, ask.deadline - this.time) }
  }

  start(options: Record<string, string>, players: PlayerId[], seed: Seed, used: readonly string[] = []): void {
    const { room, game } = this
    room.running = {
      id: game.id,
      options,
      players,
      seed,
      state: null,
      phase: game.start,
      phaseNo: 0,
      startedAt: 0,
      endsAt: 0,
      earliest: 0,
      moved: [],
      asks: [],
      scores: Object.fromEntries(players.map((id) => [id, 0])),
      gains: [],
      places: {},
      board: null,
      awards: [],
      say: null,
      used: [...used],
    }
    room.running.state = game.setup(this.ctx())
    this.enter(game.start)
    this.settle()
  }

  private enter(name: string): void {
    const { running, game } = this
    const phase = phaseOf(game, name)
    if (running.board) {
      running.board = null
      running.gains = []
    }
    running.phase = name
    running.phaseNo++
    running.moved = []
    running.startedAt = this.time
    if (phase.letIn) this.letIn()
    phase.start?.(running.state, this.ctx())
    const seconds = typeof phase.seconds === 'function' ? phase.seconds(running.state, infoOf(this.room, running)) : phase.seconds
    if (!(seconds > 0)) throw new GameError(`phase "${name}" lasts ${seconds} seconds`)
    running.endsAt = this.time + seconds * 1000
    running.earliest = this.time + (phase.minSeconds ?? 0) * 1000
    if (phase.scoreboard) {
      running.board = makeBoard(running)
      running.places = placesOf(running.scores)
    }
  }

  /** Seats for those who came late, as long as there's room in the game. */
  private letIn(): void {
    const { running, room, game } = this
    for (const seat of room.seats) {
      if (!seat.watching || seat.gone || seat.device === null || running.players.length >= game.players[1]) continue
      seat.watching = false
      running.players.push(seat.id)
      running.scores[seat.id] = 0
      game.joined?.(running.state, seat.id, this.ctx())
    }
  }

  private leave(how: 'end' | 'skip'): void {
    const phase = phaseOf(this.game, this.running.phase)
    const next = (how === 'skip' && phase.skip ? phase.skip : phase.end).call(phase, this.running.state, this.ctx())
    if (this.finished) return this.finish()
    if (typeof next !== 'string') throw new GameError(`phase "${this.running.phase}" ended without a next phase or finish()`)
    this.enter(next)
  }

  private isDone(): boolean {
    const { running, room, game } = this
    const phase = phaseOf(game, running.phase)
    const info = infoOf(room, running)
    if (phase.done) return phase.done(running.state, info)
    if (!phase.moves) return false
    return whoMayMove(game, room, running).every((id) => running.moved.includes(id) || !info.present.includes(id))
  }

  /** Lets replies run out and phases end, as far as time has come. */
  settle(): void {
    // During a pause everything stands still, whoever leaves and whatever the model says.
    if (this.room.status !== 'playing') return
    try {
      this.advance()
    } catch (e) {
      // Only a move can be refused. Anywhere else it's a mistake in the game.
      throw e instanceof Refused ? new GameError(`refuse("${e.code}") outside of a move`) : e
    }
  }

  private advance(): void {
    for (let jumps = 0; this.room.running; jumps++) {
      if (jumps > MAX_JUMPS) throw new GameError(`phases follow each other without end, at "${this.running.phase}"`)
      const late = this.running.asks.find((a) => this.time >= a.deadline)
      if (late) {
        this.deliver(late.id, late.fallback, false)
        continue
      }
      const over = this.time >= this.running.endsAt || (this.time >= this.running.earliest && this.isDone())
      if (!over) return
      this.leave('end')
    }
  }

  skip(): void {
    this.leave('skip')
    this.settle()
  }

  move(player: PlayerId, phaseNo: number, name: string, input: unknown): void {
    const { running, game, room } = this
    if (phaseNo !== running.phaseNo) throw new Refused('too-late')
    const moves = phaseOf(game, running.phase).moves
    const move = moves && Object.hasOwn(moves, name) ? moves[name] : undefined
    if (!move) throw new Refused('not-now')
    if (!whoMayMove(game, room, running).includes(player)) throw new Refused('not-you')
    if (running.moved.includes(player) && !move.change) throw new Refused('already')
    const parsed = move.input.safeParse(input)
    if (!parsed.success) throw new Refused('bad-input')
    move.run(running.state, { player, input: parsed.data }, this.ctx())
    if (this.finished) throw new GameError('finish() inside a move. Let the phase end instead')
    if (!running.moved.includes(player)) running.moved.push(player)
  }

  /** A reply from the model. Bad ones are asked for once more, then the fallback is used. */
  reply(id: number, data: unknown): void {
    const pending = this.running.asks.find((a) => a.id === id)
    if (!pending) return // too late, or already answered
    const ask = this.game.asks![pending.name]!
    const parsed = data === null ? null : ask.shape.safeParse(data)
    const good = parsed?.success && (!ask.check || ask.check(this.running.state, parsed.data, infoOf(this.room, this.running)))
    if (good) this.deliver(id, parsed.data, true)
    else if (pending.attempt === 1) {
      pending.attempt = 2
      this.asks.push(this.askOut(pending))
    } else this.deliver(id, pending.fallback, false)
    this.settle()
  }

  private deliver(id: number, data: unknown, live: boolean): void {
    const { running } = this
    const pending = running.asks.find((a) => a.id === id)!
    running.asks = running.asks.filter((a) => a.id !== id)
    try {
      this.game.asks![pending.name]!.run(running.state, { data, live, tag: pending.tag ?? undefined }, this.ctx())
    } catch (e) {
      throw live ? e : new FallbackError(`${e instanceof Error ? e.message : e} (with the fallback of "${pending.name}")`, { cause: e })
    }
  }

  left(player: PlayerId): void {
    this.game.left?.(this.running.state, player, this.ctx())
    this.settle()
  }

  back(player: PlayerId): void {
    this.game.back?.(this.running.state, player, this.ctx())
    this.settle()
  }

  private finish(): void {
    const { running, room, game } = this
    const { present } = infoOf(room, running)
    const winners = this.finished?.winners ?? null
    const points = eveningPoints(running.scores, winners, present)
    for (const [id, n] of Object.entries(points)) room.evening[id] = (room.evening[id] ?? 0) + n
    running.gains = running.board ? [] : running.gains
    const views = Object.fromEntries(
      [...running.players, null].map((id) => [id ?? 'watcher', game.view(running.state, viewerOf(room, running, id))]),
    )
    const results: Results = {
      game: running.id,
      board: makeBoard(running),
      winners: winners ? [...winners] : null,
      awards: running.awards,
      say: running.say,
      evening: points,
      views,
    }
    room.results = results
    room.running = null
    room.status = 'results'
    for (const s of room.seats) s.watching = false
    room.games++
  }
}
