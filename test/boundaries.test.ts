import { expect, test } from 'bun:test'
import { Glob } from 'bun'

// The rules in AGENTS.md that a reader could miss, checked on every import.
const allowed: Record<string, RegExp> = {
  'packages/sdk/src/**/*.ts': /^(\.|zod$)/,
  'packages/engine/src/**/*.ts': /^(\.|@urcade\/sdk$|zod$)/,
  'games/*/*.ts': /^(\.\/(?!.*\.\.)|@urcade\/sdk$|zod$)/,
  'games/*/*.tsx': /^(\.\/(?!.*\.\.)|@urcade\/(sdk|ui)$|react(\/jsx-(dev-)?runtime)?$|motion\/react$)/,
  'packages/ui/src/*.ts*': /^(\.\/|@urcade\/sdk$|react(\/jsx-(dev-)?runtime)?$|motion\/react$)/,
}

const transpiler = new Bun.Transpiler({ loader: 'tsx' })

for (const [pattern, ok] of Object.entries(allowed)) {
  test(`${pattern} imports only what it may`, async () => {
    const wrong: string[] = []
    for await (const file of new Glob(pattern).scan('.')) {
      if (file.endsWith('.test.ts')) continue
      for (const { path } of transpiler.scanImports(await Bun.file(file).text())) {
        if (!ok.test(path)) wrong.push(`${file} imports ${path}`)
      }
    }
    expect(wrong).toEqual([])
  })
}
