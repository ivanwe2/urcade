import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { installScript, SYSTEMS } from '../tools/build-desktop.ts'
import cloudflared from '../tools/cloudflared.json'

const read = (file: string) => readFileSync(join(import.meta.dir, '..', file), 'utf8')

test('the download has the same tunnel program as the container', () => {
  // Dependabot raises the one in compose.yaml. Then: bun tools/cloudflared.ts, which looks up the new files.
  expect(/cloudflare\/cloudflared:([\d.]+)@/.exec(read('compose.yaml'))?.[1]).toBe(cloudflared.version)
})

test('every system has a tunnel program with a checksum', () => {
  for (const { tunnel } of Object.values(SYSTEMS)) expect(cloudflared.sha256[tunnel]).toMatch(/^[0-9a-f]{64}$/)
})

const sums = Object.fromEntries(Object.keys(SYSTEMS).map((name, i) => [name, String(i + 1).repeat(64)]))

test('the install scripts know the version and the checksum of every download', () => {
  const [sh, ps] = ['install.sh', 'install.ps1'].map((f) => installScript(read(`tools/${f}`), '1.2.3-rc.1', sums))
  for (const [name, sum] of Object.entries(sums)) expect(name.startsWith('windows') ? ps : sh).toContain(sum)
  for (const script of [sh, ps]) {
    expect(script).toContain("'1.2.3-rc.1'")
    expect(script).not.toMatch(/@[\w-]+@/)
    // Windows' older PowerShell guesses the encoding, and guesses wrong.
    expect(script).toMatch(/^[\x00-\x7f]*$/)
  }
})

test('no script comes out with something missing or odd', () => {
  const { 'linux-x64': _, ...most } = sums
  expect(() => installScript(read('tools/install.sh'), '1.2.3', most)).toThrow('linux-x64')
  expect(() => installScript(read('tools/install.sh'), "1.2.3'; true '", sums)).toThrow('VERSION')
  expect(() => installScript(read('tools/install.sh'), '1.2.3', { ...sums, 'linux-x64': 'ABC' })).toThrow('linux-x64')
})
