import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Address, gatewayAddress, type AddressOptions } from '../src/address.ts'
import type { Known } from '../src/known.ts'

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

/** On an internet where every address works at once. */
const online = (o: AddressOptions) => new Address({ known: async () => 'yes', answers: async () => 'yes', ...o })

test('from a quick tunnel, from a file, or set by hand, in that order of importance', async () => {
  const file = join(dir, 'url')
  const tunnelMetrics = metrics('quick-one.trycloudflare.com')
  const a = online({ tunnelMetrics, file })
  await a.look()
  expect(a.get()).toBe('https://quick-one.trycloudflare.com')
  writeFileSync(file, 'https://urcade.example.ts.net\n')
  await a.look()
  expect(a.get()).toBe('https://urcade.example.ts.net')
  const fixed = online({ url: 'https://games.example.com/path', tunnelMetrics, file })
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
    const a = online({ file, tunnelMetrics: metrics('<script>') })
    await a.look()
    expect(a.get()).toBeNull()
  }
})

test('nothing runs: no address, nobody is believed', async () => {
  const a = online({ tunnelMetrics: 'http://tunnel.invalid:2000', file: '/nope', proxyHosts: 'funnel.invalid' })
  await a.look()
  expect(a.get()).toBeNull()
  expect(a.proxy('127.0.0.1')).toBeNull()
})

test('each tunnel is known for what it is', async () => {
  const a = online({ tunnelMetrics: metrics('quick-one.trycloudflare.com'), proxies: '10.1.2.3' })
  await a.look()
  expect(a.proxy('::ffff:127.0.0.1')).toBe('cloudflare')
  expect(a.proxy('10.1.2.3')).toBe('proxy')
  expect(a.proxy('10.1.2.4')).toBeNull()
  const b = online({ proxyHosts: 'localhost' })
  await b.look()
  expect(b.proxy('127.0.0.1')).toBe('proxy')
})

test('the computer a container runs on', async () => {
  const table = 'Iface\tDestination\tGateway \tFlags\neth0\t00000000\t010012AC\t0003\neth0\t000012AC\t00000000\t0001\n'
  expect(await gatewayAddress(table)).toBe('172.18.0.1')
  expect(await gatewayAddress('Iface\n')).toBeNull()
})

describe('an address is shown once the internet can find it', () => {
  const url = 'https://quick-one.trycloudflare.com'
  /** An internet we decide about. */
  const world = (extra: AddressOptions = {}) => {
    const net = { known: 'no' as Known, answers: 'unsure' as Known, now: 1000, asked: 0 }
    const a = new Address({
      tunnelMetrics: metrics('quick-one.trycloudflare.com'),
      known: async (name) => (expect(name).toBe('quick-one.trycloudflare.com'), net.asked++, net.known),
      answers: async () => (net.asked++, net.answers),
      now: () => net.now,
      ...extra,
    })
    return { a, net }
  }

  test('nobody knows it yet: no address, and since when we wait', async () => {
    const { a, net } = world()
    await a.look()
    expect(a.get()).toBeNull()
    expect(a.waiting()).toEqual({ url, since: 1000 })
    net.now += 20 * 60_000
    await a.look()
    expect(a.get()).toBeNull()
    expect(a.waiting()).toEqual({ url, since: 1000 })
    net.known = 'yes'
    net.answers = 'yes'
    await a.look()
    expect(a.get()).toBe(url)
    expect(a.waiting()).toBeNull()
  })

  test('known, but we cannot reach it ourselves: a minute later we believe it anyway', async () => {
    for (const answer of ['yes', 'unsure'] as const) {
      const { a, net } = world()
      net.known = answer
      await a.look()
      expect(a.get()).toBeNull()
      net.now += 59_000
      await a.look()
      expect(a.get()).toBeNull()
      net.now += 1000
      await a.look()
      expect(a.get()).toBe(url)
    }
  })

  test('somebody else answers there, such as Cloudflare because the tunnel is down: never believed', async () => {
    const { a, net } = world()
    net.known = 'yes'
    net.answers = 'no'
    await a.look()
    net.now += 10 * 60_000
    await a.look()
    expect(a.get()).toBeNull()
    expect(a.waiting()?.url).toBe(url)
  })

  test('once it worked it stays, and is not asked about again', async () => {
    let up = true
    const { a, net } = world({ tunnelMetrics: () => (up ? tunnelMetrics : null) })
    const tunnelMetrics = metrics('quick-one.trycloudflare.com')
    net.known = 'yes'
    net.answers = 'yes'
    await a.look()
    const asked = net.asked
    net.known = 'no'
    net.answers = 'no'
    await a.look()
    expect(a.get()).toBe(url)
    // The tunnel's own answer was late once.
    up = false
    await a.look()
    expect(a.get()).toBeNull()
    up = true
    await a.look()
    expect(a.get()).toBe(url)
    expect(net.asked).toBe(asked)
  })

  test('a new address starts over', async () => {
    let host = 'quick-one.trycloudflare.com'
    const s = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => Response.json({ hostname: host }) })
    servers.push(s)
    const found = new Set([host])
    const a = new Address({ tunnelMetrics: `http://127.0.0.1:${s.port}`, known: async (n) => (found.has(n) ? 'yes' : 'no'), answers: async () => 'yes' })
    await a.look()
    expect(a.get()).toBe(url)
    host = 'quick-two.trycloudflare.com'
    await a.look()
    expect(a.get()).toBeNull()
    expect(a.waiting()?.url).toBe('https://quick-two.trycloudflare.com')
  })

  test('what a person sets is not checked, and wins while it is set', async () => {
    const { a, net } = world()
    const fixed = world({ url: 'https://games.example.com' })
    await fixed.a.look()
    expect(fixed.a.get()).toBe('https://games.example.com')
    a.use('http://192.168.1.5:8080')
    await a.look()
    expect(a.get()).toBe('http://192.168.1.5:8080')
    expect(a.waiting()).toBeNull()
    expect(net.asked).toBe(0)
    a.use(null)
    await a.look()
    expect(a.get()).toBeNull()
    expect(a.waiting()?.url).toBe(url)
  })

  test('an answer that comes late changes nothing any more', async () => {
    for (const late of ['yes', 'no'] as const) {
      const { promise, resolve } = Promise.withResolvers<Known>()
      const { a } = world({ known: () => promise, answers: async () => 'yes' })
      const slow = a.look()
      await Bun.sleep(20)
      a.use('http://192.168.1.5:8080')
      await a.look()
      resolve(late)
      await slow
      expect(a.get()).toBe('http://192.168.1.5:8080')
      expect(a.waiting()).toBeNull()
    }
  })

  test('says when something changed, also that we started to wait', async () => {
    const { a, net } = world()
    const seen: unknown[] = []
    a.watch(() => seen.push(a.get() ?? a.waiting()?.url), 10)
    await Bun.sleep(80)
    expect(seen).toEqual([url])
    net.known = 'yes'
    net.answers = 'yes'
    await Bun.sleep(80)
    a.stop()
    expect(seen).toEqual([url, url])
    const asked = net.asked
    await Bun.sleep(40)
    expect(net.asked).toBe(asked)
  })
})
