import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fill, register } from '../tools/new-game.ts'

test('a new game gets its place in both catalogues', () => {
  const { index, screens } = register('example0', readFileSync('games/index.ts', 'utf8'), readFileSync('games/screens.ts', 'utf8'))
  expect(index).toContain("import example0 from './example0/game.ts'\n")
  expect(index).toMatch(/= \{ .*, example0 \}\n$/)
  expect(screens).toContain("import { text as example0 } from './example0/text.ts'\n")
  expect(screens).toMatch(/\n  example0: \{ text: example0, Phone: lazy\(\(\) => import\('\.\/example0\/Phone\.tsx'\)\) \},\n\}\n$/)
  const js = new Bun.Transpiler({ loader: 'tsx' })
  for (const source of [index, screens]) expect(() => js.transformSync(source)).not.toThrow()
})

test('nothing of the template stays in the new game', () => {
  for (const file of ['game.ts', 'text.ts', 'Phone.tsx', 'package.json', 'RULES.md', 'game.test.ts']) {
    const filled = fill(readFileSync(`tools/template/${file}`, 'utf8'), 'example0', "The Liar's Table", 'Масата на лъжците')
    expect(filled).not.toMatch(/template|шаблон/i)
  }
  expect(fill(readFileSync('tools/template/game.ts', 'utf8'), 'example0', "The Liar's Table", 'Масата на лъжците')).toContain(`name: { en: "The Liar's Table", bg: "Масата на лъжците" }`)
})
