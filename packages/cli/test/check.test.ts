import { expect, test } from 'bun:test'
import { defineGame, type Game } from '@urcade/sdk'
import { check, parseCheck } from '../src/check.ts'

const fine = defineGame({
  id: 'fine', name: { en: 'Fine', bg: 'Добра' }, players: [1, 3],
  setup: () => ({}), start: 'a', phases: { a: { seconds: 5, end: (_s, ctx) => ctx.finish() } },
  view: () => ({}), twin: null, guide: { play: 'Nothing happens.', moves: {} }, bot: () => null,
}) as Game
const broken: Game = { ...fine, id: 'broken', setup: () => { throw new Error('boom') } }

const run = (...args: string[]) => {
  const lines: string[] = []
  const parsed = parseCheck([...args, '--games', '3'])
  if (typeof parsed === 'string') throw new Error(parsed)
  return { code: check({ fine, broken }, parsed, (l) => lines.push(l)), lines }
}

test('a good game is fine, a broken one is not', () => {
  expect(run('fine').code).toBe(0)
  const { code, lines } = run('broken')
  expect(code).toBe(1)
  expect(lines[0]).toContain('boom')
  expect(lines[0]).toContain('What to do:')
  expect(lines[0]).toContain('seed 1')
})

test('for agents: one line of JSON per game', () => {
  const { code, lines } = run('--json')
  expect(code).toBe(1)
  expect(lines.map((l) => JSON.parse(l))).toMatchObject([
    { game: 'fine', ok: true, problem: null },
    { game: 'broken', ok: false, problem: { check: 'crash', hint: expect.any(String) } },
  ])
})

test('a game that is not in the catalogue', () => {
  expect(run('nope').lines[0]).toContain('games/index.ts')
})

test('bad arguments are explained', () => {
  expect(parseCheck(['--games', 'x'])).toContain('--games')
  expect(parseCheck(['--gmaes'])).toContain('--gmaes')
})
