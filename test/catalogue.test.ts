import { expect, test } from 'bun:test'
import { existsSync, readdirSync } from 'node:fs'
import { games } from '../games/index.ts'

test('every game folder is in the catalogue, under its own id', () => {
  const folders = readdirSync('games', { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`games/${d.name}/game.ts`)).map((d) => d.name).sort()
  expect(Object.keys(games).sort()).toEqual(folders)
  for (const [id, game] of Object.entries(games)) expect(game.id).toBe(id)
})
