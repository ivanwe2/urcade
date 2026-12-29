import { expect, test } from 'bun:test'
import { checkGame, describeProblem } from '@urcade/engine/check'
import game from './game.ts'

test('passes the checks every game passes', () => {
  const problem = checkGame(game)
  expect(problem && describeProblem(game.id, problem)).toBeNull()
}, 60_000)
