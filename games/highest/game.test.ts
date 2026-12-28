import { expect, test } from 'bun:test'
import { checkGame } from '@urcade/engine/check'
import game, { winnerOf } from './game.ts'

test('passes the checks every game passes', () => {
  expect(checkGame(game)).toBeNull()
})

test('the highest number that nobody else picked wins', () => {
  expect(winnerOf({ a: 9, b: 9, c: 4, d: 2 })).toBe('c')
  expect(winnerOf({ a: 9, b: 9 })).toBeNull()
  expect(winnerOf({})).toBeNull()
})
