import type { PlayerId } from '@urcade/sdk'

/** How a team comes to one answer. No game state in here, so every rule can be tried by itself. */

/** How many teams, for so many people. A team never has fewer than two. */
export function teamCount(people: number, wanted: string): number {
  const auto = people <= 7 ? 2 : people <= 11 ? 3 : 4
  return Math.max(2, Math.min(wanted === 'auto' ? auto : Number(wanted), Math.floor(people / 2)))
}

/** Whether a team takes one more, so that in the end all are equal, give or take one. `sizes` without the one who asks. */
export function hasRoom(sizes: readonly number[], team: number, people: number): boolean {
  const least = Math.floor(people / sizes.length)
  const bigger = people % sizes.length
  const size = sizes[team]!
  return size < least || (size === least && sizes.filter((n) => n > least).length < bigger)
}

export function smallest(sizes: readonly number[]): number {
  return sizes.indexOf(Math.min(...sizes))
}

/** What most of them chose. `null` when nobody did, or when it's a tie the captain can't break. */
export function choiceOf<T>(members: readonly PlayerId[], votes: Readonly<Record<PlayerId, T>>, captain: PlayerId | null): { choice: T | null; tied: T[] } {
  const counts = new Map<T, number>()
  for (const id of members) if (votes[id] !== undefined) counts.set(votes[id], (counts.get(votes[id]) ?? 0) + 1)
  const most = Math.max(0, ...counts.values())
  const top = [...counts].filter(([, n]) => n === most).map(([choice]) => choice)
  if (top.length <= 1) return { choice: top[0] ?? null, tied: [] }
  const captains = captain === null ? undefined : votes[captain]
  return captains !== undefined && top.includes(captains) ? { choice: captains, tied: [] } : { choice: null, tied: top }
}

/** The middle guess, so one wild one does no harm. */
export function middleOf(guesses: readonly number[]): number | null {
  if (guesses.length === 0) return null
  const sorted = [...guesses].sort((a, b) => a - b)
  const half = sorted.length / 2
  return Number.isInteger(half) ? Math.round((sorted[half - 1]! + sorted[half]!) / 2) : sorted[Math.floor(half)]!
}

/** 3 for the closest. The second gets 1 when there are three teams or more. Equally close is equally good. */
export function pointsForNumber(guesses: readonly (number | null)[], answer: number): number[] {
  const off = guesses.map((g) => (g === null ? Infinity : Math.abs(g - answer)))
  const places = [...new Set(off.filter((d) => d !== Infinity))].sort((a, b) => a - b)
  return off.map((d) => (d === Infinity ? 0 : d === places[0] ? 3 : d === places[1] && guesses.length > 2 ? 1 : 0))
}

export type Bet = 'none' | 'half' | 'all'

/** What a bet is worth. Whoever has next to nothing may still bet a little. */
export function stakeOf(points: number, bet: Bet | null): number {
  const most = Math.max(3, points)
  return bet === 'all' ? most : bet === 'half' ? Math.ceil(most / 2) : 0
}
