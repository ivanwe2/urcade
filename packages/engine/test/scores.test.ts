import { expect, test } from 'bun:test'
import { eveningPoints } from '../src/scores.ts'

test('a game counts for the evening by place, and the same points share one', () => {
  expect(eveningPoints({ a: 9, b: 7, c: 7, d: 2, e: 0 }, null, ['a', 'b', 'c', 'd', 'e'])).toEqual({ a: 5, b: 3, c: 3, d: 1, e: 1 })
})

test('in a team game only the winners get something', () => {
  expect(eveningPoints({ a: 0, b: 4, c: 1 }, ['a', 'c'], ['a', 'b', 'c'])).toEqual({ a: 3, b: 0, c: 3 })
})
