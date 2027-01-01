import { expect, test } from 'bun:test'
import { checkGame, describeProblem } from '@urcade/engine/check'
import { Table } from '../../packages/engine/test/helpers.ts'
import game from './game.ts'

test('passes the checks every game passes', () => {
  const problem = checkGame(game)
  expect(problem && describeProblem(game.id, problem)).toBeNull()
}, 60_000)

test('there is time to defend yourself, even when everyone guesses at once', () => {
  const t = new Table({ truths: game }).join('a', 'b', 'c')
  t.start('truths')
  for (const who of ['a', 'b', 'c']) t.move(who, 'statements', { truths: [`${who} one`, `${who} two`], lie: `${who} three` })
  expect(t.phase).toBe('guess')
  const { author } = t.view('a').play!.view as { author: string }
  for (const who of ['p1', 'p2', 'p3'].filter((id) => id !== author)) t.move(['a', 'b', 'c'][Number(who[1]) - 1]!, 'guess', { id: 0 })
  t.wait(19)
  expect(t.phase).toBe('guess')
  t.wait(1)
  expect(t.phase).toBe('reveal')
})
