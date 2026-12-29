import { afterEach, describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanCode, hashKey, newCode, newKey, readCookie, writeCookie } from '../src/secrets.ts'
import { TestPhone, World } from './helpers.ts'

let w: World
afterEach(async () => {
  await w?.end()
})

describe('the device cookie', () => {
  test('HttpOnly, SameSite, a year, and Secure with a __Host- name on HTTPS', () => {
    const key = newKey()
    expect(key).toHaveLength(43)
    const https = writeCookie(key, true)
    for (const part of ['__Host-urcade=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=31536000']) expect(https).toContain(part)
    expect(https).not.toContain('Domain')
    expect(writeCookie(key, false)).not.toContain('Secure')
    expect(readCookie(`a=b; __Host-urcade=${key}`, true)).toBe(key)
    // A cookie from plain HTTP is not good enough for HTTPS.
    expect(readCookie(`urcade=${key}`, true)).toBeUndefined()
    expect(readCookie('urcade=short', false)).toBeUndefined()
  })

  test('is given once, and only its hash is kept', async () => {
    w = new World()
    const admin = await w.admin()
    const again = await admin.hello()
    expect(again.headers.get('set-cookie')).toBeNull()
    const { code } = { code: ((await (await admin.post('/api/admin', { do: 'open', lang: 'bg' })).json()) as { room: string }).room }
    await admin.open()
    admin.send({ t: 'enter', room: code })
    admin.send({ t: 'join', name: 'Ivan', avatar: 'fox' })
    await admin.until((v) => v.you !== null)
    const key = admin.cookie.split('=')[1]!
    const files = readdirSync(w.dir).filter((f) => f.startsWith('test.sqlite')).map((f) => readFileSync(join(w.dir, f), 'latin1')).join('')
    expect(files).toContain(hashKey(key))
    expect(files).not.toContain(key)
    expect(JSON.stringify(admin.got)).not.toContain(hashKey(key))
  })

  test('HTTPS is recognised by the page that asks', async () => {
    w = new World()
    const host = w.hub.url.host
    const res = await fetch(new URL('/api/hello', w.hub.url), { method: 'POST', headers: { origin: `https://${host}` } })
    expect(res.headers.get('set-cookie')).toContain('__Host-urcade=')
  })
})

describe('other websites', () => {
  test('a foreign or missing Origin gets nowhere', async () => {
    w = new World()
    const p = await w.phone()
    for (const origin of ['https://evil.example', 'null', '', 'file://', `http://${w.hub.url.host}.evil.example`]) {
      expect((await p.post('/api/hello', {}, { origin })).status).toBe(403)
      expect((await p.post('/api/admin', { do: 'pair' }, { origin })).status).toBe(403)
      const ws = await fetch(new URL('/ws', w.hub.url), { headers: { cookie: p.cookie, origin, upgrade: 'websocket', connection: 'upgrade' } })
      expect(ws.status).toBe(403)
    }
  })

  test('no socket without a cookie', async () => {
    w = new World()
    const p = new TestPhone(w, 'nobody')
    expect((await fetch(new URL('/ws', w.hub.url), { headers: p.headers() })).status).toBe(401)
  })
})

describe('the admin', () => {
  test('a link works once', async () => {
    w = new World()
    const link = w.hub.admins.newLink(Date.now())
    const [a, b] = [await w.phone('a'), await w.phone('b')]
    expect((await a.post('/api/admin/claim', { key: 'x'.repeat(43) })).status).toBe(403)
    expect((await a.post('/api/admin/claim', { key: link })).status).toBe(200)
    expect((await b.post('/api/admin/claim', { key: link })).status).toBe(403)
    expect((await a.post('/api/admin', { do: 'pair' })).status).toBe(200)
    expect((await b.post('/api/admin', { do: 'pair' })).status).toBe(403)
  })

  test('an old link is no good, and a new one replaces it', () => {
    w = new World()
    const { admins } = w.hub
    const first = admins.newLink(0)
    expect(admins.claim('d', first, 15 * 60_000 + 1)).toBe(false)
    const second = admins.newLink(0)
    expect(admins.claim('d', first, 1)).toBe(false)
    expect(admins.claim('d', second, 1)).toBe(true)
    expect(admins.any()).toBe(true)
  })

  test('nobody else can open rooms, look or change anything', async () => {
    w = new World()
    const p = await w.phone()
    for (const cmd of [{ do: 'look' }, { do: 'open', lang: 'bg' }, { do: 'close', room: 'ABCDE' }, { do: 'model', on: false }, { do: 'game', game: 'mafia', on: false }]) {
      expect((await p.post('/api/admin', cmd)).status).toBe(403)
    }
    expect((await fetch(new URL('/api/admin', w.hub.url), { headers: p.headers() })).status).toBe(405)
    expect((await new TestPhone(w, 'nobody').post('/api/admin', { do: 'look' })).status).toBe(401)
  })

  test('guessing links is limited', async () => {
    w = new World()
    const p = await w.phone()
    const codes: number[] = []
    for (let i = 0; i < 62; i++) codes.push((await p.post('/api/admin/claim', { key: newKey() })).status)
    expect(codes.slice(0, 60).every((c) => c === 403)).toBe(true)
    expect(codes.at(-1)).toBe(429)
    // The right one doesn't work either now.
    expect((await p.post('/api/admin/claim', { key: w.hub.admins.newLink(Date.now()) })).status).toBe(429)
  })

  test('plays Mafia without seeing more than any other player', async () => {
    w = new World()
    const { people } = await w.party(6)
    const [admin] = people as [TestPhone]
    admin.send({ t: 'host', command: { do: 'choose', game: 'mafia' } })
    admin.send({ t: 'host', command: { do: 'start' } })
    for (const p of people) await p.until((v) => v.play !== null)
    for (const p of people) p.move('ready', {})
    const seen = await (await admin.post('/api/admin', { do: 'look' })).text()
    expect(seen).toContain('guest1')
    for (const secret of ['killer', 'detective', 'doctor', 'citizen', 'role', 'view', 'device', 'seed']) expect(seen).not.toContain(secret)
    const keys = (p: TestPhone) => Object.keys(p.view!.play!.view as object).sort()
    for (const p of people) expect(keys(p)).toEqual(keys(admin))
  })
})

describe('room codes', () => {
  test('5 letters nobody mixes up, spread evenly', () => {
    const codes = Array.from({ length: 2000 }, () => newCode(5))
    for (const c of codes) expect(c).toMatch(/^[A-HJKMNP-Z]{5}$/)
    expect(new Set(codes).size).toBeGreaterThan(1990)
    expect(cleanCode(' ab-cd e ')).toBe('ABCDE')
  })

  test('wrong ones are limited, for one address and for all', async () => {
    let ip = '10.0.0.1'
    w = new World({ proxy: () => 'cloudflare' })
    const guess = async (n: number) => {
      const p = await w.phone(ip)
      await p.open({ 'cf-connecting-ip': ip })
      const out: string[] = []
      for (let i = 0; i < n; i++) {
        p.send({ t: 'enter', room: 'QQQQQ' })
        out.push((await p.next('no')).code)
        await Bun.sleep(i % 8 === 7 ? 0 : 0)
        if (i % 25 === 24) await p.open({ 'cf-connecting-ip': ip }) // a new connection, a new burst
      }
      return out
    }
    const first = await guess(61)
    expect(first.slice(0, 60).every((c) => c === 'no-room')).toBe(true)
    expect(first[60]).toBe('slow-down')
    ip = '10.0.0.2'
    expect((await guess(1))[0]).toBe('no-room')
  })

  test('someone who has a seat gets back in while others are guessing', async () => {
    w = new World()
    const { code, people } = await w.party(2)
    const [host] = people
    for (let i = 0; i < 60; i++) await host!.post('/api/admin/claim', { key: newKey() })
    const stranger = await (await w.phone('stranger')).open()
    stranger.send({ t: 'enter', room: code })
    expect((await stranger.next('no')).code).toBe('slow-down')
    people[1]!.got.length = 0
    await people[1]!.open()
    people[1]!.send({ t: 'enter', room: code })
    expect((await people[1]!.until(() => true)).you).toBe('p2')
  })

  test('only what our own proxy added to the list of addresses counts', async () => {
    w = new World({ proxy: () => 'proxy' })
    const p = await w.phone()
    const statuses: number[] = []
    for (let i = 0; i < 61; i++) {
      // Cloudflare's header means nothing here: anyone can send it through another proxy.
      statuses.push((await p.post('/api/admin/claim', { key: newKey() }, { 'x-forwarded-for': `10.0.0.${i}, 203.0.113.7`, 'cf-connecting-ip': `10.0.1.${i}` })).status)
    }
    expect(statuses.at(-1)).toBe(429)
  })

  test('headers about the address count only from our own tunnel', async () => {
    w = new World() // nothing is trusted
    const p = await w.phone()
    const statuses: number[] = []
    for (let i = 0; i < 61; i++) {
      statuses.push((await p.post('/api/admin/claim', { key: newKey() }, { 'cf-connecting-ip': `10.0.0.${i}` })).status)
    }
    expect(statuses.at(-1)).toBe(429)
  })
})

describe('messages', () => {
  test('too big closes the connection, nonsense is refused', async () => {
    w = new World()
    const p = await (await w.phone()).open()
    for (const bad of ['{', '[]', '{"t":"nope"}', '{"t":"move"}', '{"t":"host","command":{"do":"launch"}}', 'null']) {
      p.ws!.send(bad)
      expect((await p.next('no')).code).toBe('bad-input')
    }
    p.ws!.send(JSON.stringify({ t: 'enter', room: 'x'.repeat(5000) }))
    await p.gone()
  })

  test('too many close it as well', async () => {
    w = new World()
    const p = await (await w.phone()).open()
    for (let i = 0; i < 60; i++) p.send({ t: 'ping' })
    expect(await p.gone()).toEqual({ code: 4008, reason: 'slow-down' })
  })

  test('nobody can play before sitting down', async () => {
    w = new World()
    const { code } = await w.party(2)
    const p = await (await w.phone('stranger')).open()
    p.send({ t: 'host', command: { do: 'start' } })
    expect((await p.next('no')).code).toBe('no-room')
    p.send({ t: 'enter', room: code })
    await p.until((v) => v.you === null)
    p.send({ t: 'host', command: { do: 'start' } })
    expect((await p.next('no')).code).toBe('not-host')
    p.send({ t: 'handover', seat: 'p1' })
    expect((await p.next('no')).code).toBe('not-host')
  })
})

test('one address can not use up every connection', async () => {
  w = new World()
  const p = await w.phone()
  const phones = await Promise.all(Array.from({ length: 80 }, (_, i) => w.phone(`p${i}`)))
  for (const x of phones) await x.open()
  await expect(p.open()).rejects.toThrow()
  // Someone who's playing gets in all the same.
  const admin = phones[1]!
  await admin.post('/api/admin/claim', { key: w.hub.admins.newLink(Date.now()) })
  const { room } = (await (await admin.post('/api/admin', { do: 'open', lang: 'en' })).json()) as { room: string }
  admin.send({ t: 'enter', room })
  admin.send({ t: 'join', name: 'Ana', avatar: 'fox' })
  await admin.until((v) => v.you !== null)
  await admin.open()
  phones[0]!.ws!.close()
  await phones[0]!.gone()
  await Bun.sleep(20)
  await p.open()
})

test('a connection that never goes into a room is closed', async () => {
  w = new World({ enterMs: 30 })
  const p = await (await w.phone()).open()
  expect(await p.gone()).toEqual({ code: 4001, reason: 'idle' })
  const { people } = await w.party(1)
  await Bun.sleep(60)
  expect(people[0]!.closed).toBeNull()
})

test('the log of a whole evening holds no names, answers, codes or cookies', async () => {
  w = new World()
  const { code, people } = await w.party(4)
  people[0]!.send({ t: 'host', command: { do: 'choose', game: 'whobot' } })
  people[0]!.send({ t: 'host', command: { do: 'start' } })
  for (const p of people) await p.until((v) => v.play !== null)
  for (const p of people) p.move('question', { question: 'Who snores the loudest?', topic: 'divorce' })
  await people[0]!.until((v) => v.play!.phase === 'mix')
  await people[0]!.post('/api/admin', { do: 'close', room: code })
  await people[1]!.next('bye')
  const log = w.log.join('\n')
  for (const secret of ['guest', 'snores', 'divorce', code, people[0]!.cookie.split('=')[1]!]) expect(log).not.toContain(secret)
})
