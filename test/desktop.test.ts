import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SYSTEMS } from '../tools/build-desktop.ts'
import cloudflared from '../tools/cloudflared.json'

const read = (file: string) => readFileSync(join(import.meta.dir, '..', file), 'utf8')

test('the download has the same tunnel program as the container', () => {
  // Dependabot raises the one in compose.yaml. Then: bun tools/cloudflared.ts, which looks up the new files.
  expect(/cloudflare\/cloudflared:([\d.]+)@/.exec(read('compose.yaml'))?.[1]).toBe(cloudflared.version)
})

test('every system has a tunnel program with a checksum', () => {
  for (const { tunnel } of Object.values(SYSTEMS)) expect(cloudflared.sha256[tunnel]).toMatch(/^[0-9a-f]{64}$/)
})
