import type { Lang, PlayerId, Seed } from '@urcade/sdk'

/** How long someone may be gone before the game goes on without them. */
export const GRACE_MS = 60_000
/** How long a room without anyone in it is kept. */
export const EMPTY_MS = 15 * 60_000
export const MAX_SEATS = 24
export const MAX_AGENTS = 4

export type Seat = {
  id: PlayerId
  name: string
  avatar: string
  /** Who sits here: an opaque key from the hub. null once removed. Never shown to anyone. */
  device: string | null
  connected: boolean
  /** Since when they're disconnected, in wall time. null while connected. */
  awaySince: number | null
  /** Away for longer than the grace period. */
  gone: boolean
  /** Came while a game was running. Plays from the next one. */
  watching: boolean
  /** The hub says this person runs the server or opened the room. */
  mayHost: boolean
  /** An AI agent sits here, not a person. Everyone can see that. */
  agent: boolean
  /** The game they'd like next. Missing in rooms saved before 0.3. */
  wish?: string | null
  /** The last few move ids, so a move that's sent twice counts once. */
  recent: string[]
}

export type Gain = { player: PlayerId; points: number; reason: string }

export type PendingAsk = {
  id: number
  name: string
  tag: string | null
  system: string
  input: unknown
  fallback: unknown
  attempt: 1 | 2
  /** In game time. */
  deadline: number
}

export type BoardRow = {
  id: PlayerId
  points: number
  place: number
  gained: { points: number; reason: string }[]
  /** Places moved since the last scoreboard. Positive is up. */
  up: number
}

export type Running = {
  id: string
  options: Record<string, string>
  /** Everyone who started it. */
  players: PlayerId[]
  seed: Seed
  state: unknown
  phase: string
  /** Counts phases, so a move made for an earlier one is refused. */
  phaseNo: number
  /** In game time. */
  startedAt: number
  endsAt: number
  earliest: number
  moved: PlayerId[]
  asks: PendingAsk[]
  scores: Record<PlayerId, number>
  /** Since the last scoreboard. */
  gains: Gain[]
  places: Record<PlayerId, number>
  board: BoardRow[] | null
  awards: { player: PlayerId; award: string }[]
  /** What the AI host says right now. */
  say: string | null
  /** What this game has used on this server, oldest first. Missing in games saved before there was such a list. */
  used?: string[]
}

export type Results = {
  game: string
  board: BoardRow[]
  winners: PlayerId[] | null
  awards: { player: PlayerId; award: string }[]
  say: string | null
  /** Points for the evening. */
  evening: Record<PlayerId, number>
  /** The last view of every player and of a watcher, for the final screen. */
  views: Record<string, unknown>
}

/** Everything about a room. Plain JSON: saving it saves the game. */
export type Room = {
  v: 1
  code: string
  lang: Lang
  status: 'lobby' | 'playing' | 'paused' | 'results'
  /** In the order they joined. */
  seats: Seat[]
  nextSeat: number
  /** The first seat with `mayHost` that's here. Without one, whoever has been here longest. */
  host: PlayerId | null
  banned: string[]
  /** Devices of AI agents the host has invited. */
  agents: string[]
  /** Nobody new gets in, not even to watch. */
  locked: boolean
  chosen: { game: string; options: Record<string, string> } | null
  running: Running | null
  results: Results | null
  /** Points for the evening, across games. */
  evening: Record<PlayerId, number>
  games: number
  /** Numbers for requests to the model. Never used twice in a room, so a late reply can't reach another game. */
  nextAsk: number
  /** What each game wants to know the next time it's played here. */
  memory: Record<string, unknown>
  /** Randomness for the room. Every game gets a seed of its own from it. */
  seed: Seed
  /** Game time: stands still while paused, while nobody is here, and while the hub is down. */
  clock: { passed: number; since: number | null }
  emptySince: number | null
  /** Set when a game broke, until the next one starts. */
  broke: string | null
}

export function createRoom(o: { code: string; lang: Lang; seed: Seed; now: number }): Room {
  return {
    v: 1,
    code: o.code,
    lang: o.lang,
    status: 'lobby',
    seats: [],
    nextSeat: 1,
    host: null,
    banned: [],
    agents: [],
    locked: false,
    chosen: null,
    running: null,
    results: null,
    evening: {},
    games: 0,
    nextAsk: 1,
    memory: {},
    seed: [...o.seed],
    clock: { passed: 0, since: null },
    emptySince: o.now,
    broke: null,
  }
}

export type HostCommand =
  | { do: 'choose'; game: string; options?: Record<string, string> }
  | { do: 'start' }
  | { do: 'pause' }
  | { do: 'resume' }
  /** `no` is the phase the host saw. A tap that comes late doesn't skip the next one. */
  | { do: 'skip'; no?: number | undefined }
  | { do: 'end' }
  | { do: 'lobby' }
  | { do: 'lang'; lang: Lang }
  | { do: 'lock'; on: boolean }
  | { do: 'remove'; seat: PlayerId }

export type RoomEvent =
  | { type: 'join'; device: string; name: string; avatar: string; mayHost?: boolean }
  | { type: 'connect'; device: string }
  | { type: 'disconnect'; device: string }
  | { type: 'move'; device: string; id: string; phaseNo: number; move: string; input: unknown }
  /** `used` comes with `start`: what that game has used on this server, oldest first. The hub keeps it. */
  | { type: 'host'; device: string; command: HostCommand; used?: readonly string[] }
  /** What somebody would like to play next. null takes it back. The host still decides. */
  | { type: 'wish'; device: string; game: string | null }
  /** The hub made and checked a one-time code. The engine only moves the seat. */
  | { type: 'handover'; seat: PlayerId; device: string }
  /** What the model said, already parsed. null when it failed. */
  | { type: 'reply'; ask: number; data: unknown }
  /** The host invites an AI agent. The hub made its key. */
  | { type: 'invite'; device: string }
  | { type: 'alarm' }
  /** Showing the game failed, so its rules can't be trusted either. */
  | { type: 'broke' }
  /** The hub is back. `aliveAt` is when it was last seen running. */
  | { type: 'restart'; aliveAt: number }

/** A request for the hub to send to the model. */
export type AskOut = { id: number; system: string; input: unknown; schema: unknown; ms: number }

export type StepResult = {
  room: Room
  /** Why nothing changed, as a code the phone translates. */
  refused?: string
  asks: AskOut[]
  /** Devices to disconnect. */
  bye: { device: string; why: 'removed' | 'moved' }[]
  /** What a game has used just now, for the hub to keep. */
  used?: { game: string; ids: string[] }
  /** The room is done and can be deleted. */
  closed?: true
  /** A mistake in a game's code. For the log. */
  error?: Error
}
