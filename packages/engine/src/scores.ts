import type { PlayerId } from '@urcade/sdk'
import type { BoardRow, Running } from './room.ts'

/** Places by points. The same points share a place, and the next place is skipped. */
export function placesOf(scores: Record<PlayerId, number>): Record<PlayerId, number> {
  const all = Object.values(scores)
  return Object.fromEntries(Object.entries(scores).map(([id, n]) => [id, 1 + all.filter((m) => m > n).length]))
}

/** The scoreboard now, with what changed since the last one. */
export function makeBoard(game: Running): BoardRow[] {
  const places = placesOf(game.scores)
  return game.players
    .map((id) => ({
      id,
      points: game.scores[id] ?? 0,
      place: places[id]!,
      gained: game.gains.filter((g) => g.player === id).map(({ points, reason }) => ({ points, reason })),
      up: (game.places[id] ?? places[id]!) - places[id]!,
    }))
    .sort((a, b) => a.place - b.place)
}

/** What a game is worth for the evening: 5, 3, 2, then 1. In a team game only the winners get something, 3 each. */
export function eveningPoints(
  scores: Record<PlayerId, number>,
  winners: readonly PlayerId[] | null,
  finished: readonly PlayerId[],
): Record<PlayerId, number> {
  if (winners) return Object.fromEntries(finished.map((id) => [id, winners.includes(id) ? 3 : 0]))
  const places = placesOf(Object.fromEntries(finished.map((id) => [id, scores[id] ?? 0])))
  return Object.fromEntries(finished.map((id) => [id, [5, 3, 2][places[id]! - 1] ?? 1]))
}
