import { expect, test } from 'bun:test'
import { Glob } from 'bun'

// The rules in AGENTS.md that a reader could miss, checked on every import.
const allowed: Record<string, RegExp> = {
  'packages/sdk/src/**/*.ts': /^(\.|zod$)/,
  'packages/engine/src/**/*.ts': /^(\.|@urcade\/sdk$|zod$)/,
  'games/*/**/*.ts': /^(\.\/(?!.*\.\.)|@urcade\/sdk$|zod$)/,
  'games/*/*.tsx': /^(\.\/(?!.*\.\.)|@urcade\/(sdk|ui)$|react(\/jsx-(dev-)?runtime)?$|motion\/react$)/,
  'packages/ui/src/*.ts*': /^(\.\/|@urcade\/sdk$|react(\/jsx-(dev-)?runtime)?$|motion\/react$)/,
}

// Each by its own rules: `<T>(x: T)` is fine in a .ts file and a broken tag in a .tsx file.
const transpilers = { ts: new Bun.Transpiler({ loader: 'ts' }), tsx: new Bun.Transpiler({ loader: 'tsx' }) }

for (const [pattern, ok] of Object.entries(allowed)) {
  test(`${pattern} imports only what it may`, async () => {
    const wrong: string[] = []
    for await (const file of new Glob(pattern).scan('.')) {
      if (file.endsWith('.test.ts') || file.includes('node_modules')) continue
      const transpiler = file.endsWith('.tsx') ? transpilers.tsx : transpilers.ts
      for (const { path } of transpiler.scanImports(await Bun.file(file).text())) {
        if (!ok.test(path)) wrong.push(`${file} imports ${path}`)
      }
    }
    expect(wrong).toEqual([])
  })
}
