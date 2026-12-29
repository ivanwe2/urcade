import { afterEach, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Address, gatewayAddress } from '../src/address.ts'

const dir = mkdtempSync(join(tmpdir(), 'urcade-address-'))
const servers: { stop(force?: boolean): unknown }[] = []
afterEach(() => {
  for (const s of servers.splice(0)) s.stop(true)
})

/** What cloudflared answers. */
const metrics = (hostname: string) => {
  const s = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => Response.json({ hostname }) })
  servers.push(s)
  return `http://localhost:${s.port}`
}

test('from a quick tunnel, from a file, or set by hand, in that order of importance', async () => {
  const file = join(dir, 'url')
  const tunnelMetrics = metrics('quick-one.trycloudflare.com')
  const a = new Address({ tunnelMetrics, file })
  await a.look()
  expect(a.get()).toBe('https://quick-one.trycloudflare.com')
  writeFileSync(file, 'https://urcade.example.ts.net\n')
  await a.look()
  expect(a.get()).toBe('https://urcade.example.ts.net')
  const fixed = new Address({ url: 'https://games.example.com/path', tunnelMetrics, file })
  await fixed.look()
  expect(fixed.get()).toBe('https://games.example.com')
  rmSync(file)
  await a.look()
  expect(a.get()).toBe('https://quick-one.trycloudflare.com')
})

test('nonsense is no address', async () => {
  const file = join(dir, 'bad')
  for (const text of ['', 'http://plain.example.com', 'https://x', 'https://evil.example.com/"><script>', 'https://a b.example.com']) {
    writeFileSync(file, text)
    const a = new Address({ file, tunnelMetrics: metrics('<script>') })
    await a.look()
    expect(a.get()).toBeNull()
  }
})

test('nothing runs: no address, nobody is believed', async () => {
  const a = new Address({ tunnelMetrics: 'http://tunnel.invalid:2000', file: '/nope', proxyHosts: 'funnel.invalid' })
  await a.look()
  expect(a.get()).toBeNull()
  expect(a.proxy('127.0.0.1')).toBeNull()
})

test('each tunnel is known for what it is', async () => {
  const a = new Address({ tunnelMetrics: metrics('quick-one.trycloudflare.com'), proxies: '10.1.2.3' })
  await a.look()
  expect(a.proxy('::ffff:127.0.0.1')).toBe('cloudflare')
  expect(a.proxy('10.1.2.3')).toBe('proxy')
  expect(a.proxy('10.1.2.4')).toBeNull()
  const b = new Address({ proxyHosts: 'localhost' })
  await b.look()
  expect(b.proxy('127.0.0.1')).toBe('proxy')
})

test('the computer a container runs on', async () => {
  const table = 'Iface\tDestination\tGateway \tFlags\neth0\t00000000\t010012AC\t0003\neth0\t000012AC\t00000000\t0001\n'
  expect(await gatewayAddress(table)).toBe('172.18.0.1')
  expect(await gatewayAddress('Iface\n')).toBeNull()
})
