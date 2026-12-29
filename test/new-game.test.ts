import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fill, register } from '../tools/new-game.ts'

test('a new game gets its place in both catalogues', () => {
  const { index, screens } = register('liars', readFileSync('games/index.ts', 'utf8'), readFileSync('games/screens.ts', 'utf8'))
  expect(index).toContain("import liars from './liars/game.ts'\n")
  expect(index).toMatch(/= \{ .*, liars \}\n$/)
  expect(screens).toContain("import { text as liars } from './liars/text.ts'\n")
  expect(screens).toMatch(/\n  liars: \{ text: liars, Phone: lazy\(\(\) => import\('\.\/liars\/Phone\.tsx'\)\) \},\n\}\n$/)
  const js = new Bun.Transpiler({ loader: 'tsx' })
  for (const source of [index, screens]) expect(() => js.transformSync(source)).not.toThrow()
})

test('nothing of the template stays in the new game', () => {
  for (const file of ['game.ts', 'text.ts', 'Phone.tsx', 'package.json', 'RULES.md', 'game.test.ts']) {
    const filled = fill(readFileSync(`tools/template/${file}`, 'utf8'), 'liars', "The Liar's Table", 'Масата на лъжците')
    expect(filled).not.toMatch(/template|шаблон/i)
  }
  expect(fill(readFileSync('tools/template/game.ts', 'utf8'), 'liars', "The Liar's Table", 'Масата на лъжците')).toContain(`name: { en: "The Liar's Table", bg: "Масата на лъжците" }`)
})
