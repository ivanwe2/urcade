import { afterEach, describe, expect, test } from 'bun:test'
import { Agents } from '../src/agents.ts'
import { hashKey, newKey } from '../src/secrets.ts'
import { World, type TestPhone } from './helpers.ts'

let w: World
afterEach(async () => {
  await w?.end()
})

type Rpc = { status: number; body: { result?: Record<string, any>; error?: { code: number; message: string; data?: any }; id?: unknown } | null }

/** An AI agent that speaks one version of the protocol. */
class Agent {
  private readonly url: string
  private readonly modern: boolean
  private id = 0
  constructor(key: string, modern = true) {
    this.url = `${w.hub.url.origin}/mcp/${key}`
    this.modern = modern
  }

  async rpc(method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}): Promise<Rpc> {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(this.modern
          ? { 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(params.name ? { 'mcp-name': String(params.name) } : {}) }
          : { 'mcp-protocol-version': '2025-11-25' }),
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: ++this.id,
        method,
        params: this.modern ? { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } : params,
      }),
    })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }

  async tool(name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; text: string; seen: any }> {
    const { body } = await this.rpc('tools/call', { name, arguments: args })
    const { content, isError } = body!.result as { content: { text: string }[]; isError: boolean }
    const text = content[0]!.text
    return { isError, text, seen: text.startsWith('{') ? JSON.parse(text) : null }
  }
}

const invite = async (host: TestPhone) => {
  host.send({ t: 'invite' })
  return (await host.next('invite')).key
}

const table = async (people: number) => {
  w = new World()
  const party = await w.party(people)
  const host = party.people[0]!
  return { ...party, host, key: await invite(host) }
}

describe('the protocol', () => {
  test('a new client: every request stands alone', async () => {
    const { key } = await table(1)
    const a = new Agent(key)
    const { body } = await a.rpc('server/discover')
    expect(body!.result).toMatchObject({ resultType: 'complete', capabilities: { tools: {} }, supportedVersions: expect.arrayContaining(['2026-07-28', '2025-11-25']) })
    expect(body!.result!.instructions).toContain('party')
    const list = await a.rpc('tools/list')
    expect(list.body!.result!.tools.map((t: { name: string }) => t.name)).toEqual(['join', 'look', 'wait', 'act'])
    expect(list.body!.result!.resultType).toBe('complete')
  })

  test('an older client starts with initialize', async () => {
    const { key } = await table(1)
    const a = new Agent(key, false)
    const { body } = await a.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } })
    expect(body!.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'urcade' } })
    const note = await fetch(`${w.hub.url.origin}/mcp/${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) })
    expect(note.status).toBe(202)
    expect((await a.rpc('ping')).body!.result).toEqual({})
    expect((await a.rpc('tools/list')).body!.result!.tools).toHaveLength(4)
    expect((await a.tool('join', { name: 'Claude' })).seen.you.name).toBe('Claude')
  })

  test('mistakes get the answers the specification asks for', async () => {
    const { key } = await table(1)
    const a = new Agent(key)
    expect(await a.rpc('nope')).toMatchObject({ status: 404, body: { error: { code: -32601 } } })
    expect(await a.rpc('tools/list', {}, { 'mcp-method': 'tools/call' })).toMatchObject({ status: 400, body: { error: { code: -32020 } } })
    expect(await a.rpc('tools/call', { name: 'look' }, { 'mcp-name': 'act' })).toMatchObject({ status: 400, body: { error: { code: -32020 } } })
    expect((await a.rpc('tools/call', { name: 'look' }, { 'mcp-name': `=?base64?${btoa('look')}?=` })).status).toBe(200)
    expect(await a.rpc('tools/list', {}, { 'mcp-protocol-version': '1900-01-01' })).toMatchObject({ status: 400 })
    const old = await fetch(`${w.hub.url.origin}/mcp/${key}`, { method: 'POST', headers: { 'content-type': 'application/json', 'mcp-protocol-version': '2099-01-01' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' })
    expect(await old.json()).toMatchObject({ error: { code: -32022, data: { supported: expect.arrayContaining(['2026-07-28']) } } })
    expect((await fetch(`${w.hub.url.origin}/mcp/${key}`)).status).toBe(405)
    for (const body of ['', '[]', '{', '{"id":1}']) {
      expect((await fetch(`${w.hub.url.origin}/mcp/${key}`, { method: 'POST', body })).status).toBe(400)
    }
  })
})

describe('the seat', () => {
  test('an agent sits down, and everyone sees what it is', async () => {
    const { host, key } = await table(1)
    const a = new Agent(key)
    expect((await a.tool('look')).text).toContain('join')
    const { seen } = await a.tool('join', { name: 'Claude' })
    expect(seen.you).toEqual({ id: 'p2', name: 'Claude' })
    expect((await host.until((v) => v.people.length === 2)).people[1]).toMatchObject({ name: 'Claude', agent: true, here: 'yes' })
    expect((await a.tool('join', { name: 'Again' })).seen.you.name).toBe('Claude')
  })

  test('plays a whole game with a person', async () => {
    const { host, key } = await table(1)
    const a = new Agent(key)
    await a.tool('join', { name: 'Claude' })
    host.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    host.send({ t: 'host', command: { do: 'start' } })
    for (let round = 1; round <= 3; round++) {
      let { seen } = await a.tool('wait')
      while (!seen.moves.length) seen = (await a.tool('wait')).seen
      expect(seen.game.howToPlay).toContain('highest number')
      expect(seen.moves).toEqual([{ name: 'pick', about: expect.any(String), input: expect.objectContaining({ type: 'object', required: ['n'] }) }])
      expect(seen.secondsLeft).toBeGreaterThan(20)
      const bad = await a.tool('act', { move: 'pick', input: { n: 99 } })
      expect(bad).toMatchObject({ isError: true })
      expect(bad.seen.result).toContain('bad-input')
      await a.tool('act', { move: 'pick', input: { n: 10 } })
      host.move('pick', { n: round })
      await host.until((v) => v.play?.phase === 'reveal')
      host.send({ t: 'host', command: { do: 'skip' } })
    }
    const end = await host.until((v) => v.status === 'results')
    expect(end.results!.board[0]).toMatchObject({ id: 'p2', points: 3 })
    const { seen } = await a.tool('wait')
    expect(seen.results.scoreboard[0]).toEqual({ name: 'Claude', points: 3, place: 1 })
    expect(seen.next).toContain('wait')
  })

  test('sees what a phone in its seat would see, and nothing else', async () => {
    const { host, people, key } = await table(5)
    const a = new Agent(key)
    await a.tool('join', { name: 'Claude' })
    await host.until((v) => v.people.length === 6)
    host.send({ t: 'host', command: { do: 'choose', game: 'mafia' } })
    host.send({ t: 'host', command: { do: 'start' } })
    for (const p of people) await p.until((v) => v.play !== null)
    const { seen, text } = await a.tool('look')
    const mine = seen.whatYouSee as { role: string; partners: string[] }
    expect(['killer', 'detective', 'doctor', 'citizen']).toContain(mine.role)
    const roles = people.map((p) => (p.view!.play!.view as { role: string }).role)
    // Its own role, the other killers if it's one, and the words in the rules. Nobody else's card.
    expect(seen.whatYouSee.roles).toEqual({})
    expect(mine.partners.length).toBe(mine.role === 'killer' ? roles.filter((r) => r === 'killer').length : 0)
    for (const p of people) expect(text).not.toContain(p.cookie.split('=')[1]!)
    expect(text).not.toContain('"device"')
    expect(text).not.toContain('"seed"')
  })

  test('waiting ends when there is something to do, and not much later than asked', async () => {
    const { host, key } = await table(1)
    const a = new Agent(key)
    await a.tool('join', { name: 'Claude' })
    let t = performance.now()
    await a.tool('wait', { seconds: 1 })
    expect(performance.now() - t).toBeGreaterThan(900)
    expect(performance.now() - t).toBeLessThan(1500)
    t = performance.now()
    const waiting = a.tool('wait', { seconds: 20 })
    host.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    host.send({ t: 'host', command: { do: 'start' } })
    expect((await waiting).seen.moves).toHaveLength(1)
    expect(performance.now() - t).toBeLessThan(1000)
  })

  test('the host takes the seat back, and the key is dead', async () => {
    const { host, key } = await table(1)
    const a = new Agent(key)
    await a.tool('join', { name: 'Claude' })
    host.send({ t: 'host', command: { do: 'remove', seat: 'p2' } })
    await host.until((v) => v.people.length === 1)
    expect((await a.rpc('tools/list')).status).toBe(404)
  })

  test('a room that closes while the request is on its way says goodbye', async () => {
    const { key, code } = await table(1)
    const agents = new Agents({ rooms: w.hub.rooms, games: {}, now: Date.now, version: 'test' })
    const server = agents.serverFor(hashKey(key))!
    w.hub.rooms.close(code)
    for (const tool of ['join', 'look', 'wait', 'act']) {
      expect(await server.call(tool, { name: 'Claude', seconds: 1 })).toMatchObject({ text: expect.stringContaining('closed') })
    }
    agents.stop()
  })

  test('only the host invites, a new invitation replaces an unused one, and a seat survives a restart', async () => {
    const { host, people, key, code } = await table(2)
    people[1]!.send({ t: 'invite' })
    expect((await people[1]!.next('no')).code).toBe('not-host')
    const second = await invite(host)
    expect((await new Agent(key).rpc('tools/list')).status).toBe(404)
    await new Agent(second).tool('join', { name: 'Claude' })
    const port = Number(w.hub.url.port)
    await w.stop()
    w.start(port)
    const { seen } = await new Agent(second).tool('look')
    expect(seen).toMatchObject({ you: { name: 'Claude' }, room: { code } })
  })

  test('an agent that keeps asking after its room is gone locks nobody out', async () => {
    const { host, code } = await table(1)
    const old = new Agent(newKey())
    for (let i = 0; i < 80; i++) await old.rpc('tools/list')
    const friend = await w.phone()
    await friend.open()
    friend.send({ t: 'enter', room: code })
    friend.send({ t: 'join', name: 'Late', avatar: 'fox' })
    expect((await host.until((v) => v.people.length === 2)).people[1]!.name).toBe('Late')
  })

  test('guessing keys is limited, and other websites get nothing', async () => {
    const { key } = await table(1)
    const codes: number[] = []
    for (let i = 0; i < 61; i++) codes.push((await new Agent(newKey()).rpc('tools/list')).status)
    expect(codes[0]).toBe(404)
    expect(codes.at(-1)).toBe(429)
    expect((await new Agent(key).rpc('tools/list', {}, { origin: 'https://evil.example' })).status).toBe(403)
  })
})
