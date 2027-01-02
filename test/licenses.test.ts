import { expect, test } from 'bun:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { licenses } from '../tools/licenses.ts'

function write(root: string, path: string, text: string): void {
  const file = join(root, path)
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}

function pkg(root: string, path: string, body: Record<string, unknown>): void {
  write(root, join(path, 'package.json'), JSON.stringify(body))
}

function withTree(fn: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'licenses-'))
  try {
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('the real repo ships react, react-dom, scheduler and zod, but not dev tools', () => {
  const out = licenses(process.cwd())
  const headings = out.split('\n').filter((line) => /^\S+ \S+ \(/.test(line))
  for (const name of ['react', 'react-dom', 'scheduler', 'zod']) {
    expect(headings.some((h) => h.startsWith(`${name} `))).toBe(true)
  }
  expect(headings.some((h) => h.startsWith('typescript '))).toBe(false)
  expect(headings.some((h) => h.startsWith('vite '))).toBe(false)
  expect(new Set(headings).size).toBe(headings.length)
  expect(out.startsWith('Urcade\n')).toBe(true)
  for (const heading of headings) {
    const after = out.slice(out.indexOf(heading) + heading.length)
    expect(after.split('\n').slice(1).join('\n').trim()).not.toBe('')
  }
})

test('a nested version wins over the one at the top', () => {
  withTree((root) => {
    write(root, 'LICENSE', 'Our licence.\n')
    pkg(root, '.', { name: 'root', dependencies: { a: '^1.0.0' } })
    pkg(root, 'node_modules/a', { name: 'a', version: '1.0.0', license: 'MIT', dependencies: { b: '^1.0.0' } })
    write(root, 'node_modules/a/LICENSE', 'A licence.\n')
    pkg(root, 'node_modules/b', { name: 'b', version: '1.0.0', license: 'MIT' })
    write(root, 'node_modules/b/LICENSE', 'Top b licence.\n')
    pkg(root, 'node_modules/a/node_modules/b', { name: 'b', version: '2.0.0', license: 'Apache-2.0' })
    write(root, 'node_modules/a/node_modules/b/LICENSE', 'Nested b licence.\n')
    const out = licenses(root)
    expect(out).toContain('b 2.0.0 (Apache-2.0)\nNested b licence.')
    expect(out).not.toContain('Top b licence.')
  })
})

test('workspace packages are skipped', () => {
  withTree((root) => {
    write(root, 'LICENSE', 'Our licence.\n')
    pkg(root, '.', { name: 'root', dependencies: { '@local/one': 'workspace:*', real: '^1.0.0' } })
    pkg(root, 'packages/one', { name: '@local/one', version: '0.0.0' })
    pkg(root, 'node_modules/real', { name: 'real', version: '1.0.0', license: 'MIT' })
    write(root, 'node_modules/real/LICENSE', 'Real licence.\n')
    const out = licenses(root)
    expect(out).toContain('real 1.0.0 (MIT)')
    expect(out).not.toContain('@local/one')
  })
})

test('a package without a licence file and without a license field throws', () => {
  withTree((root) => {
    write(root, 'LICENSE', 'Our licence.\n')
    pkg(root, '.', { name: 'root', dependencies: { bare: '^1.0.0' } })
    pkg(root, 'node_modules/bare', { name: 'bare', version: '1.0.0' })
    expect(() => licenses(root)).toThrow('bare')
  })
})

test('a package without a licence file falls back to its license field', () => {
  withTree((root) => {
    write(root, 'LICENSE', 'Our licence.\n')
    pkg(root, '.', { name: 'root', dependencies: { bare: '^1.0.0' } })
    pkg(root, 'node_modules/bare', { name: 'bare', version: '1.0.0', license: 'BSD-3-Clause' })
    const out = licenses(root)
    expect(out).toContain('bare 1.0.0 (BSD-3-Clause)\nNo licence file in the package. Its package.json says: BSD-3-Clause')
  })
})

test('a NOTICE file is included next to the licence', () => {
  withTree((root) => {
    write(root, 'LICENSE', 'Our licence.\n')
    pkg(root, '.', { name: 'root', dependencies: { noted: '^1.0.0' } })
    pkg(root, 'node_modules/noted', { name: 'noted', version: '1.0.0', license: 'MIT' })
    write(root, 'node_modules/noted/LICENSE', 'Noted licence.\n')
    write(root, 'node_modules/noted/NOTICE', 'Noted notice.\n')
    const out = licenses(root)
    expect(out).toContain('Noted licence.')
    expect(out).toContain('Noted notice.')
  })
})

test('dependencies of apps are found in the app node_modules', () => {
  withTree((root) => {
    write(root, 'LICENSE', 'Our licence.\n')
    pkg(root, '.', { name: 'root' })
    pkg(root, 'apps/web', { name: 'web', dependencies: { local: '^1.0.0' } })
    pkg(root, 'apps/web/node_modules/local', { name: 'local', version: '1.0.0', license: 'MIT' })
    write(root, 'apps/web/node_modules/local/LICENSE', 'Local licence.\n')
    expect(licenses(root)).toContain('local 1.0.0 (MIT)\nLocal licence.')
  })
})
