import type { z } from 'zod'
import type { Random } from './random.ts'

export type Lang = 'bg' | 'en'
/** A text in every language players can choose. */
export type Text = Record<Lang, string>
/** A seat in the room, such as "p3". Never a device or a name. */
export type PlayerId = string

export type Player = { readonly id: PlayerId; readonly name: string }

export type GameOption = {
  name: Text
  /** Value to label, in the order they're shown. */
  values: Record<string, Text>
  /** One of the values. Not "the first one": JavaScript sorts keys that look like numbers. */
  default: string
}

/** What every function of a game can read. */
export type Info = {
  /** Everyone who started this game, also those who left. */
  readonly players: readonly Player[]
  /** Those who are still here. */
  readonly present: readonly PlayerId[]
  /** Those who have made a move in this phase. */
  readonly moved: readonly PlayerId[]
  readonly phase: string
  readonly lang: Lang
  /** Option to chosen value. */
  readonly options: Readonly<Record<string, string>>
}

/** What a moment feels like. Phones know what each one sounds like. */
export type Cue = 'start' | 'write' | 'vote' | 'reveal' | 'scores' | 'night' | 'morning' | 'talk' | 'verdict' | 'end'

/** What a game can do besides changing its state. */
export type Ctx = Info & {
  readonly random: Random
  /** Milliseconds since this phase began, in game time. For quizzes where speed counts. */
  readonly elapsed: number
  /**
   * The AI host's line. Every phone shows it above the game, until the next one or null.
   * Public at once, so never put a secret in it.
   */
  say(text: string | null): void
  /** Points are public at once. A game with secrets gives them at the end. `reason` is a key in the game's text. */
  score(player: PlayerId, points: number, reason: string): void
  /** A title at the end, such as "best detective". `award` is a key in the game's text. */
  award(player: PlayerId, award: string): void
  /** Asks the AI model. The answer comes to `asks[name].run`, sooner or later, or the fallback does. */
  ask(name: string, request: AskRequest): void
  /** What this game remembered the last time it was played in this room. null the first time. */
  readonly memory: unknown
  /** Keeps something for the next time, such as questions already used. Plain JSON, gone when the room closes. */
  remember(value: unknown): void
  /** What this game has used on this server, in any room, oldest first. */
  readonly used: readonly string[]
  /**
   * Marks something that shouldn't come back soon, such as a question. It's remembered after the room
   * closes, so only ids from the game's own lists: small letters, digits and "-". Never what a player wrote.
   */
  use(...ids: string[]): void
  /** Ends the game. With `winners` it was a team game. */
  finish(result?: { winners: readonly PlayerId[] }): void
}

export type AskRequest = {
  /** Instructions. Never put players' text here. */
  system: string
  /** Data for the model, players' text included. */
  input: unknown
  /** How long it may take. */
  seconds: number
  /** Used when the model is off, late or wrong. Must fit the shape. */
  fallback: unknown
  /** Comes back with the reply, to tell requests apart. */
  tag?: string
}

export type Move<S, I> = {
  input: z.ZodType<I>
  /** Changes the state. `refuse('code')` turns the move down and undoes everything. */
  run(state: S, move: { player: PlayerId; input: I }, ctx: Ctx): void
  /** The player may move again until the phase ends. The last one counts. */
  change?: boolean
  /** Who may notice what was chosen before the phase ends. By default nobody. */
  seenBy?: 'all' | ((state: S, player: PlayerId, info: Info) => readonly PlayerId[])
}

export type Phase<S, M> = {
  /** How long it lasts at most. */
  seconds: number | ((state: S, info: Info) => number)
  /** It doesn't end sooner than this, even when everyone is done. */
  minSeconds?: number
  /** Shows the scoreboard, with what was gained since the last one. */
  scoreboard?: boolean
  /** People who came late get a seat when this phase begins. See `joined`. */
  letIn?: boolean
  /** Sound for the moment this phase begins. The same for everyone, whatever they know. */
  cue?: Cue
  moves?: { [K in keyof M]: Move<S, M[K]> }
  /** Who may move. By default everyone. */
  who?(state: S, info: Info): readonly PlayerId[]
  /** Whether it can end now. By default when everyone who may move and is here has moved. */
  done?(state: S, info: Info): boolean
  start?(state: S, ctx: Ctx): void
  /** Returns the next phase, or calls `ctx.finish()`. */
  end(state: S, ctx: Ctx): string | void
  /** Like `end`, when the host skips. By default the same as `end`. */
  skip?(state: S, ctx: Ctx): string | void
}

export type Ask<S, D> = {
  shape: z.ZodType<D>
  /** A second look at a reply that fits the shape. `false` asks once more, then takes the fallback. */
  check?(state: S, data: D, info: Info): boolean
  /** `live` is false for a fallback. */
  run(state: S, reply: { data: D; live: boolean; tag: string | undefined }, ctx: Ctx): void
}

export type Viewer = Info & {
  /** Whose screen it is. null for people who only watch. */
  readonly player: PlayerId | null
}

export type GameDef<S, V, M, A> = {
  /** Lower case letters and digits, the same as the folder. */
  id: string
  name: Text
  /** The fewest and the most players. */
  players: readonly [number, number]
  options?: Record<string, GameOption>
  /** The first state. Plain JSON: no Map, Set, Date or undefined. */
  setup(ctx: Omit<Ctx, 'finish' | 'score' | 'award'>): S
  start: string
  phases: { [P in keyof M]: Phase<S, M[P]> }
  asks?: { [K in keyof A]: Ask<S, A[K]> }
  /** What this viewer may see. Everything in it reaches their phone. */
  view(state: S, viewer: Viewer): V
  /** Someone came late and has a seat now. Only in games with a phase that has `letIn`. */
  joined?(state: S, player: PlayerId, ctx: Ctx): void
  /** Someone left for good, or came back. */
  left?(state: S, player: PlayerId, ctx: Ctx): void
  back?(state: S, player: PlayerId, ctx: Ctx): void
  /**
   * For the leak check: the same game with everything this viewer must not know shuffled.
   * Their view has to stay the same. null says that this game deals no secrets.
   */
  twin: null | ((state: S, viewer: Viewer, random: Random) => S)
  /**
   * For AI agents that take a seat, in English: what the game is about and what each move does.
   * They see the view as JSON and the schema of every move, but nobody's screens.
   */
  guide: { play: string; moves: Record<string, string> }
  /** What a made-up player does. null means nothing right now. */
  bot(view: V, info: Viewer & { random: Random }): { move: string; input: unknown } | null
}

/** A game as the engine sees it. */
// biome-ignore lint/suspicious/noExplicitAny: the engine never looks inside a state
export type Game = GameDef<any, any, any, any>

export function defineGame<S, V, M, A = Record<never, never>>(game: GameDef<S, V, M, A>): GameDef<S, V, M, A> {
  return game
}

/** Thrown by `refuse`. The code is translated on the phone. */
export class Refused extends Error {
  readonly code: string
  constructor(code: string) {
    super(`refused: ${code}`)
    this.code = code
  }
}

export function refuse(code: string): never {
  throw new Refused(code)
}
