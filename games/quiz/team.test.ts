import { describe, expect, test } from 'bun:test'
import { choiceOf, hasRoom, middleOf, pointsForNumber, stakeOf, teamCount } from './team.ts'

describe('how many teams', () => {
  test('by the number of people', () => {
    expect([4, 7, 8, 11, 12, 24].map((n) => teamCount(n, 'auto'))).toEqual([2, 2, 3, 3, 4, 4])
  })
  test('what the host wants, but never a team of one', () => {
    expect(teamCount(12, '2')).toBe(2)
    expect(teamCount(7, '4')).toBe(3)
    expect(teamCount(4, '3')).toBe(2)
  })
})

describe('room in a team', () => {
  test('equal teams', () => {
    expect([0, 1].map((t) => hasRoom([3, 2], t, 6))).toEqual([false, true])
  })
  test('one more, as often as it has to be', () => {
    expect([0, 1].map((t) => hasRoom([3, 2], t, 7))).toEqual([true, true])
    expect([0, 1].map((t) => hasRoom([4, 2], t, 7))).toEqual([false, true])
    expect([0, 1].map((t) => hasRoom([4, 3], t, 7))).toEqual([false, false])
  })
})

describe('the answer of a team', () => {
  const team = ['a', 'b', 'c', 'd']
  test('what most of them chose, whatever the captain says', () => {
    expect(choiceOf(team, { a: 1, b: 2, c: 2 }, 'a').choice).toBe(2)
  })
  test('with a tie, the captain decides', () => {
    expect(choiceOf(team, { a: 1, b: 2, c: 2, d: 1 }, 'd').choice).toBe(1)
  })
  test('a captain who chose something else, or nothing, decides nothing', () => {
    expect(choiceOf([...team, 'e'], { a: 1, b: 2, c: 2, d: 1, e: 3 }, 'e')).toEqual({ choice: null, tied: [1, 2] })
    expect(choiceOf(team, { a: 1, b: 2 }, 'c')).toEqual({ choice: null, tied: [1, 2] })
  })
  test('nobody, and people from other teams', () => {
    expect(choiceOf(team, {}, 'a')).toEqual({ choice: null, tied: [] })
    expect(choiceOf(team, { x: 1, y: 1, a: 0 }, null).choice).toBe(0)
  })
})

describe('the number of a team', () => {
  test('the middle one, so a wild one does no harm', () => {
    expect(middleOf([40, 9_999_999, 50])).toBe(50)
    expect(middleOf([10, 40, 51, 900])).toBe(46)
    expect(middleOf([7])).toBe(7)
    expect(middleOf([])).toBeNull()
  })
  test('closest 3, with three teams the second 1', () => {
    expect(pointsForNumber([90, 120], 100)).toEqual([3, 0])
    expect(pointsForNumber([90, 120, 500], 100)).toEqual([3, 1, 0])
    expect(pointsForNumber([90, 110, 500, null], 100)).toEqual([3, 3, 1, 0])
    expect(pointsForNumber([null, null], 100)).toEqual([0, 0])
  })
})

test('a bet: nothing, half, all, and something to bet for everyone', () => {
  expect([0, 2, 9].map((points) => [stakeOf(points, 'none'), stakeOf(points, 'half'), stakeOf(points, 'all')])).toEqual([[0, 2, 3], [0, 2, 3], [0, 5, 9]])
  expect(stakeOf(9, null)).toBe(0)
})
