import { afterEach, describe, expect, test } from 'bun:test'
import type { Waiting } from '../src/address.ts'
import { newKey } from '../src/secrets.ts'
import type { Way, WayView } from '../src/server.ts'
import { World } from './helpers.ts'

let w: World
afterEach(() => w.end())

/** A phone that comes in through this door. */
const through = (door: { url: string }) => w.phone('guest', door.url)

describe('several doors into one server', () => {
  test('people from every door are in the same room', async () => {
    w = new World()
    const { code, people } = await w.party(1)
    const guest = await through(w.hub.listen({ hostname: '127.0.0.1', port: 0 }))
    await guest.open()
    guest.send({ t: 'enter', room: code })
    guest.send({ t: 'join', name: 'Guest', avatar: 'fox' })
    await people[0]!.until((v) => v.people.length === 2)
  })

  test("the tunnel's header is believed at the tunnel's own door, and at no other", async () => {
    w = new World()
    const tunnel = await through(w.hub.listen({ hostname: '127.0.0.1', port: 0, from: 'cloudflare' }))
    const wifi = await through(w.hub.listen({ hostname: '127.0.0.1', port: 0 }))
    const front = await w.phone('front')
    const last = async (p: typeof front) => {
      let status = 0
      for (let i = 0; i < 61; i++) status = (await p.post('/api/admin/claim', { key: newKey() }, { 'cf-connecting-ip': `10.0.${i}.1` })).status
      return status
    }
    expect(await last(tunnel)).toBe(403)
    expect(await last(front)).toBe(429)
    expect(await last(wifi)).toBe(429)
  })

  test('closing a door sends away only those who came through it', async () => {
    w = new World()
    const { code, people } = await w.party(1)
    const door = w.hub.listen({ hostname: '127.0.0.1', port: 0 })
    const guest = await through(door)
    await guest.open()
    guest.send({ t: 'enter', room: code })
    await guest.until(() => true)
    await door.close()
    await guest.gone()
    expect(people[0]!.closed).toBeNull()
    expect(await fetch(door.url).then(() => 'open', () => 'closed')).toBe('closed')
  })

  test('a stopped server leaves no door open', async () => {
    w = new World()
    const door = w.hub.listen({ hostname: '127.0.0.1', port: 0 })
    expect((await fetch(`${door.url}/healthz`)).status).toBe(200)
    await w.end()
    expect(await fetch(door.url).then(() => 'open', () => 'closed')).toBe('closed')
  })
})

describe('an address that takes a while', () => {
  test('the room and the admin page know we are waiting for one', async () => {
    let waiting: Waiting | null = { url: 'https://four-words.trycloudflare.com', since: Date.now() - 65_000 }
    let address: string | null = null
    w = new World({ address: () => address, waiting: () => waiting })
    const { people } = await w.party(1)
    const [host] = people
    const room = () => host!.got.findLast((m) => m.t === 'room')
    expect(room()).toMatchObject({ address: null, waiting: true })
    const look = async () => (await host!.post('/api/admin', { do: 'look' })).json() as Promise<{ address: string | null; waiting: number | null }>
    const { waiting: seconds } = await look()
    expect(seconds).toBeGreaterThanOrEqual(65)
    expect(seconds).toBeLessThan(70)
    // Nobody should hand it on before it works.
    expect(JSON.stringify([room(), await look()])).not.toContain('four-words')
    address = waiting.url
    waiting = null
    w.hub.addressChanged()
    await host!.until(() => (room() as { address: string | null }).address !== null)
    expect(room()).toMatchObject({ address: 'https://four-words.trycloudflare.com', waiting: false })
    expect(await look()).toMatchObject({ address: 'https://four-words.trycloudflare.com', waiting: null })
  })
})

describe('internet or home Wi-Fi', () => {
  const start = () => {
    const set: Way[] = []
    const view: WayView = { now: 'internet', internet: 'on', wifi: true }
    w = new World({ way: { show: () => view, set: async (way) => void (set.push(way), (view.now = way)) } })
    return set
  }

  test('an admin changes it on this computer', async () => {
    const set = start()
    const admin = await w.admin()
    expect(await (await admin.post('/api/admin', { do: 'look' })).json()).toMatchObject({ way: { now: 'internet', internet: 'on', wifi: true } })
    expect(await (await admin.post('/api/admin', { do: 'way', way: 'wifi' })).json()).toMatchObject({ way: { now: 'wifi' } })
    expect((await admin.post('/api/admin', { do: 'way', way: 'bluetooth' })).status).toBe(400)
    expect(set).toEqual(['wifi'])
  })

  test('not from anywhere else, and not without being an admin', async () => {
    const set = start()
    const admin = await w.admin()
    const guest = await w.phone()
    expect((await guest.post('/api/admin', { do: 'way', way: 'wifi' })).status).toBe(403)
    for (const from of ['cloudflare', undefined] as const) {
      const door = w.hub.listen({ hostname: '127.0.0.1', port: 0, ...(from ? { from } : {}) })
      const away = await through(door)
      away.cookie = admin.cookie
      const res = await away.post('/api/admin', { do: 'way', way: 'wifi' })
      expect([res.status, await res.json()]).toEqual([403, { code: 'only-here' }])
    }
    expect(set).toEqual([])
  })

  test('a server that cannot change it says nothing about it', async () => {
    w = new World()
    const admin = await w.admin()
    expect(((await (await admin.post('/api/admin', { do: 'look' })).json()) as { way: unknown }).way).toBeNull()
    expect((await admin.post('/api/admin', { do: 'way', way: 'wifi' })).status).toBe(404)
  })
})
