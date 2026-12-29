import type { Cue, Game, Lang, PlayerId } from '@urcade/sdk'
import { z } from '@urcade/sdk'
import { gameTime, phaseOf, viewerOf, whoMayMove } from './play.ts'
import type { BoardRow, Room } from './room.ts'
import { placesOf } from './scores.ts'
import type { Games } from './step.ts'

export type Person = {
  id: PlayerId
  name: string
  avatar: string
  here: 'yes' | 'away' | 'gone'
  watching: boolean
  /** An AI agent, not a person. */
  agent: boolean
  /** The game they'd like next. */
  wish: string | null
}

/** Everything one phone gets. If it isn't in here, that phone can't know it. */
export type PhoneView = {
  code: string
  lang: Lang
  status: Room['status']
  locked: boolean
  you: PlayerId | null
  host: PlayerId | null
  people: Person[]
  chosen: Room['chosen']
  broke: string | null
  play: null | {
    game: string
    options: Record<string, string>
    phase: string
    phaseNo: number
    /** Milliseconds left in this phase, when this was sent. */
    left: number
    /** Whether that time is running. */
    ticking: boolean
    /** This seat is in the game. */
    playing: boolean
    /** This seat may move in this phase. */
    may: boolean
    moved: PlayerId[]
    board: BoardRow[] | null
    /** The AI host's line. */
    say: string | null
    cue: Cue | null
    /** Someone who came late gets into this game soon, not only into the next one. */
    soon: boolean
    view: unknown
  }
  results: null | {
    game: string
    board: BoardRow[]
    winners: PlayerId[] | null
    awards: { player: PlayerId; award: string }[]
    say: string | null
    evening: Record<PlayerId, number>
    view: unknown
  }
  evening: { id: PlayerId; points: number; place: number }[]
}

const letsIn = (game: Game) => Object.values(game.phases as Record<string, { letIn?: boolean }>).some((p) => p.letIn)

/** The moves this seat can make right now, with the shape of their input. For AI agents. */
export function openMoves(room: Room, device: string, games: Games): { name: string; input: unknown }[] {
  const { running } = room
  const seat = room.seats.find((s) => s.device === device)
  const game = running && games[running.id]
  if (!running || !game || !seat || room.status !== 'playing' || !whoMayMove(game, room, running).includes(seat.id)) return []
  const moved = running.moved.includes(seat.id)
  return Object.entries(phaseOf(game, running.phase).moves ?? {})
    .filter(([, move]) => !moved || move.change)
    .map(([name, move]) => ({ name, input: z.toJSONSchema(move.input) }))
}

/** What the seat of this device may see. Without a seat, or with null: what everyone may see. */
export function phoneView(room: Room, device: string | null, now: number, games: Games): PhoneView {
  const seat = device === null ? undefined : room.seats.find((s) => s.device === device)
  const you = seat?.id ?? null
  const { running, results } = room
  const game = running && games[running.id]
  const inUse = new Set([...(running?.players ?? []), ...(results?.board.map((r) => r.id) ?? []), ...Object.keys(room.evening)])
  const places = placesOf(room.evening)

  return {
    code: room.code,
    lang: room.lang,
    status: room.status,
    locked: room.locked,
    you,
    host: room.host,
    people: room.seats
      .filter((s) => s.device !== null || inUse.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        avatar: s.avatar,
        here: s.gone ? 'gone' : s.connected ? 'yes' : 'away',
        watching: s.watching,
        agent: s.agent,
        wish: s.wish ?? null,
      })),
    chosen: room.chosen,
    broke: room.broke,
    play:
      running && game
        ? {
            game: running.id,
            options: running.options,
            phase: running.phase,
            phaseNo: running.phaseNo,
            left: Math.max(0, running.endsAt - gameTime(room, now)),
            ticking: room.clock.since !== null,
            playing: you !== null && running.players.includes(you),
            may: you !== null && whoMayMove(game, room, running).includes(you),
            moved: [...running.moved].sort(),
            board: running.board,
            say: running.say,
            cue: phaseOf(game, running.phase).cue ?? null,
            soon: Boolean(seat?.watching) && letsIn(game) && running.players.length < game.players[1],
            view: game.view(running.state, viewerOf(room, running, you)),
          }
        : null,
    results: results && {
      game: results.game,
      board: results.board,
      winners: results.winners,
      awards: results.awards,
      say: results.say,
      evening: results.evening,
      view: (you !== null && results.views[you]) || results.views.watcher,
    },
    evening: Object.entries(room.evening)
      .map(([id, points]) => ({ id, points, place: places[id]! }))
      .sort((a, b) => a.place - b.place),
  }
}
