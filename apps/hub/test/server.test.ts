import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHub, type Hub } from '../src/server.ts'
import { Store } from '../src/store.ts'

let hub: Hub
let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'urcade-'))
  const web = join(dir, 'web')
  mkdirSync(join(web, 'assets'), { recursive: true })
  writeFileSync(join(web, 'index.html'), '<!doctype html><title>Urcade</title>')
  writeFileSync(join(web, 'assets', 'app-abc.js'), 'export {}')
  writeFileSync(join(dir, 'secret.txt'), 'secret')
  hub = startHub({ port: 0, webDir: web, store: new Store(':memory:'), games: {} })
})

afterAll(async () => {
  await hub.stop()
  rmSync(dir, { recursive: true })
})

test('healthz answers without details', async () => {
  const res = await fetch(new URL('/healthz', hub.url))
  expect(res.status).toBe(200)
  expect(await res.text()).toBe('ok')
})

test('serves the page, and serves it again for a room link', async () => {
  for (const path of ['/', '/r/ABCDE']) {
    const res = await fetch(new URL(path, hub.url))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(res.headers.get('cache-control')).toBe('no-cache')
    expect(await res.text()).toContain('Urcade')
  }
})

test('files with a hash in their name are cached for good', async () => {
  const res = await fetch(new URL('/assets/app-abc.js', hub.url))
  expect(res.status).toBe(200)
  expect(res.headers.get('cache-control')).toContain('immutable')
})

test('a missing asset is a 404, not the page', async () => {
  expect((await fetch(new URL('/assets/nope.js', hub.url))).status).toBe(404)
})

test('nothing outside the web folder can be read', async () => {
  for (const path of ['/assets/..%2f..%2fsecret.txt', '/assets/%2e%2e/%2e%2e/secret.txt', '/assets/..%5c..%5csecret.txt']) {
    const res = await fetch(hub.url.origin + path)
    expect(await res.text()).not.toContain('secret')
  }
})

test('scripts only from the server itself, and no framing', async () => {
  const csp = (await fetch(hub.url)).headers.get('content-security-policy') ?? ''
  expect(csp).toContain("default-src 'none'")
  expect(csp).toContain("script-src 'self'")
  expect(csp).toContain("frame-ancestors 'none'")
  expect(csp).not.toContain('unsafe')
})

test('only GET and HEAD for pages', async () => {
  expect((await fetch(hub.url, { method: 'POST' })).status).toBe(405)
})
