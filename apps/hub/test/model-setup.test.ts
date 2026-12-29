import { afterEach, describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanUrl, connect } from '../src/model-setup.ts'
import type { ModelAsk } from '../src/model.ts'
import { World, type TestPhone } from './helpers.ts'

const KEY = 'sk-very-secret-key-123'
const ask: ModelAsk = { system: 'be brief', input: {}, schema: { type: 'object' }, ms: 2000 }

type Seen = { method: string; path: string; key: string | null; body: any }
type Fake = { url: string; seen: Seen[]; stop(): void }
const fakes: Fake[] = []
let w: World

/** A server that speaks like OpenAI's. `accept` turns requests down the way strict servers do. */
function fake(o: { accept?: (body: any) => boolean; models?: string[]; status?: number; question?: string; slowMs?: number } = {}): Fake {
  const seen: Seen[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    idleTimeout: 60,
    async fetch(req) {
      if (o.slowMs) await Bun.sleep(o.slowMs)
      const body = req.method === 'POST' ? await req.json() : null
      const path = new URL(req.url).pathname
      seen.push({ method: req.method, path, key: req.headers.get('authorization'), body })
      if (o.status) return new Response('no', { status: o.status, headers: { location: 'http://127.0.0.1:1/' } })
      if (path === '/v1/models') return Response.json({ data: (o.models ?? ['b-model', 'a-model']).map((id) => ({ id })) })
      if (o.accept && !o.accept(body)) return Response.json({ error: 'unknown field' }, { status: 400 })
      return Response.json({ choices: [{ message: { content: JSON.stringify({ question: o.question ?? 'Кой закъснява винаги?' }) }, finish_reason: 'stop' }] })
    },
  })
  const f = { url: `http://127.0.0.1:${server.port}/v1`, seen, stop: () => void server.stop(true) }
  fakes.push(f)
  return f
}

afterEach(async () => {
  for (const f of fakes.splice(0)) f.stop()
  await w?.end()
})

async function run(phone: TestPhone, command: Record<string, unknown>, extra: Record<string, string> = {}): Promise<{ status: number; text: string; data: any }> {
  const res = await phone.post('/api/admin', command, extra)
  const text = await res.text()
  return { status: res.status, text, data: JSON.parse(text) }
}

describe('the address', () => {
  test.each([
    ['https://openrouter.ai/api/v1', 'https://openrouter.ai/api/v1'],
    ['https://openrouter.ai/api/v1/', 'https://openrouter.ai/api/v1'],
    [' https://openrouter.ai/api/v1/chat/completions ', 'https://openrouter.ai/api/v1'],
    ['openrouter.ai/api/v1', 'https://openrouter.ai/api/v1'],
    ['http://192.168.1.10:8080', 'http://192.168.1.10:8080/v1'],
    ['192.168.1.10:8080', 'http://192.168.1.10:8080/v1'],
    ['localhost:11434', 'http://localhost:11434/v1'],
    ['mybox:1234', 'http://mybox:1234/v1'],
    ['https://api.deepseek.com?x=1#y', 'https://api.deepseek.com/v1'],
  ])('%s becomes %s', (typed, clean) => expect(cleanUrl(typed)).toBe(clean))

  test.each(['', 'ftp://box/v1', 'file:///etc/passwd', 'https://me:secret@box.example/v1', 'http://', 'not an address'])('"%s" is turned down', (typed) => {
    expect(cleanUrl(typed)).toBeNull()
  })
})

describe('talking to servers of all kinds', () => {
  const config = (baseUrl: string) => ({ baseUrl, model: 'm' })

  test('asks the model not to think first, unless it may', async () => {
    const f = fake()
    await connect({ ...config(f.url), think: false }).ask(ask)
    await connect({ ...config(f.url), think: true }).ask(ask)
    expect(f.seen[0]!.body.chat_template_kwargs).toEqual({ enable_thinking: false })
    expect(f.seen[1]!.body.chat_template_kwargs).toBeUndefined()
  })

  test('every provider has a switch of its own, and gets only that one', async () => {
    const sent: any[] = []
    const real = globalThis.fetch
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)))
      return Response.json({ choices: [{ message: { content: '{}' } }] })
    }) as unknown as typeof fetch
    try {
      for (const url of ['https://openrouter.ai/api/v1', 'https://api.deepseek.com/v1', 'http://localhost:11434/v1']) await connect({ ...config(url), think: false }).ask(ask)
    } finally {
      globalThis.fetch = real
    }
    const switches = sent.map(({ reasoning, thinking, reasoning_effort, chat_template_kwargs }) => ({ reasoning, thinking, reasoning_effort, chat_template_kwargs }))
    expect(switches as unknown[]).toEqual([{ reasoning: { enabled: false } }, { thinking: { type: 'disabled' } }, { reasoning_effort: 'none' }])
    // DeepSeek takes a schema and then ignores it, so it gets the schema in words.
    expect(sent[1].response_format).toEqual({ type: 'json_object' })
    expect(sent[1].messages[0].content).toContain('"type":"object"')
  })

  test('a server that refuses the switch is asked without it, and that is remembered', async () => {
    const f = fake({ accept: (b) => !('chat_template_kwargs' in b) })
    const model = connect({ ...config(f.url), think: false })
    expect((await model.ask(ask)).ok).toBe(true)
    const before = f.seen.length
    expect(before).toBeGreaterThan(1)
    expect((await model.ask(ask)).ok).toBe(true)
    expect(f.seen.length).toBe(before + 1)
  })

  test('a server without schemas gets the schema in words', async () => {
    const f = fake({ accept: (b) => b.response_format.type === 'json_object' })
    expect((await connect({ ...config(f.url), think: false }).ask(ask)).ok).toBe(true)
    expect(f.seen.at(-1)!.body.chat_template_kwargs).toEqual({ enable_thinking: false })
  })

  test('a server that wants none of our settings', async () => {
    const f = fake({ accept: (b) => Object.keys(b).sort().join() === 'messages,model,stream' })
    expect((await connect({ ...config(f.url), think: false }).ask(ask)).ok).toBe(true)
    expect(f.seen.at(-1)!.body.messages[0].content).toContain('"type":"object"')
  })

  test('one question that is refused changes nothing for the next ones', async () => {
    let picky = false
    const f = fake({ accept: (b) => !picky || !('chat_template_kwargs' in b) })
    const model = connect({ ...config(f.url), think: false })
    await model.ask(ask)
    picky = true
    expect(await model.ask(ask)).toMatchObject({ ok: false, status: 400 })
    picky = false
    await model.ask(ask)
    expect(f.seen.length).toBe(3)
    expect(f.seen.every((s) => 'chat_template_kwargs' in s.body)).toBe(true)
  })

  test('a wrong key is not tried again and again', async () => {
    const f = fake({ status: 401 })
    expect(await connect({ ...config(f.url), think: false }).ask(ask)).toMatchObject({ ok: false, why: 'http', status: 401 })
    expect(f.seen.length).toBe(1)
  })

  test('a server that sends us elsewhere is not followed, so the key stays here', async () => {
    const f = fake({ status: 307 })
    expect(await connect({ ...config(f.url), key: KEY, think: false }).ask(ask)).toMatchObject({ ok: false, why: 'http', status: 307 })
  })

  test('in a container, "localhost" means the computer around it', async () => {
    const f = fake()
    const port = new URL(f.url).port
    expect((await connect({ ...config(`http://localhost:${port}/v1`), think: false }, 'nowhere.invalid').ask(ask)).ok).toBe(false)
    expect((await connect({ ...config(`http://localhost:${port}/v1`), think: false }, '127.0.0.1').ask(ask)).ok).toBe(true)
  })
})

describe('on the admin page', () => {
  test('only for an admin', async () => {
    const f = fake()
    w = new World()
    const guest = await w.phone()
    for (const command of [
      { do: 'model-find' },
      { do: 'model-list', url: f.url },
      { do: 'model-try', url: f.url, name: 'm', think: false },
      { do: 'model-save', url: f.url, name: 'm', think: false },
      { do: 'model-forget' },
    ])
      expect((await run(guest, command)).status).toBe(403)
    expect(f.seen).toEqual([])
  })

  test('shows which models there are', async () => {
    const f = fake({ models: ['zeta', 'alpha', 'nomic-embed-text'] })
    w = new World()
    const admin = await w.admin()
    expect((await run(admin, { do: 'model-list', url: f.url, key: KEY })).data).toEqual({ url: f.url, models: ['alpha', 'zeta'] })
    expect(f.seen[0]).toMatchObject({ method: 'GET', path: '/v1/models', key: `Bearer ${KEY}` })
    expect((await run(admin, { do: 'model-list', url: 'ftp://x' })).data).toMatchObject({ why: 'bad-url' })
    expect((await run(admin, { do: 'model-list', url: 'http://127.0.0.1:1' })).data).toMatchObject({ why: 'unreachable' })
    expect((await run(admin, { do: 'model-list', url: fake({ status: 401 }).url })).data).toMatchObject({ why: 'http', status: 401 })
  })

  test('trying saves nothing', async () => {
    const f = fake({ question: 'Кой би се загубил първи?' })
    w = new World()
    const admin = await w.admin()
    const { data } = await run(admin, { do: 'model-try', url: f.url, name: 'm1', key: KEY, think: false })
    expect(data).toMatchObject({ sample: 'Кой би се загубил първи?', ms: expect.any(Number) })
    expect(f.seen[0]!.body.model).toBe('m1')
    expect((await run(admin, { do: 'look' })).data.model).toMatchObject({ name: null, hasKey: false })
  })

  test('an answer that is no question is not good enough', async () => {
    const f = fake({ question: '' })
    w = new World()
    const admin = await w.admin()
    expect((await run(admin, { do: 'model-try', url: f.url, name: 'm', think: false })).data).toMatchObject({ sample: null, why: 'not-json' })
  })

  test('a saved model is used at once, and after a restart', async () => {
    const f = fake()
    w = new World()
    const admin = await w.admin()
    const saved = await run(admin, { do: 'model-save', url: `${f.url}/`, name: ' m1 ', key: KEY, think: true })
    expect(saved.data.model).toEqual({ name: 'm1', url: f.url, hasKey: true, think: true, fixed: false, on: true, last: null })
    expect((await run(admin, { do: 'test-model' })).data).toMatchObject({ sample: 'Кой закъснява винаги?', model: { last: { ok: true } } })
    const { port } = w.hub.url
    await w.stop()
    w.start(Number(port))
    await run(admin, { do: 'test-model' })
    expect(f.seen.map((s) => s.key)).toEqual([`Bearer ${KEY}`, `Bearer ${KEY}`])
  })

  test('the key never comes back out', async () => {
    const f = fake()
    w = new World()
    const admin = await w.admin()
    const answers = []
    for (const command of [
      { do: 'model-try', url: f.url, name: 'm', key: KEY, think: false },
      { do: 'model-save', url: f.url, name: 'm', key: KEY, think: false },
      { do: 'look' },
      { do: 'test-model' },
      { do: 'model-list', url: f.url },
    ])
      answers.push((await run(admin, command)).text)
    expect(answers.join() + w.log.join()).not.toContain(KEY)
  })

  test('the key stays with its address: a new one starts without', async () => {
    const mine = fake()
    const other = fake()
    w = new World()
    const admin = await w.admin()
    await run(admin, { do: 'model-save', url: mine.url, name: 'm', key: KEY, think: false })
    for (const command of ['model-list', 'model-try', 'model-save']) await run(admin, { do: command, url: other.url, name: 'm', think: false })
    await run(admin, { do: 'test-model' })
    expect(other.seen.length).toBe(3)
    expect(other.seen.every((s) => s.key === null)).toBe(true)
    // And going back doesn't bring it back.
    expect((await run(admin, { do: 'model-save', url: mine.url, name: 'm', think: false })).data.model.hasKey).toBe(false)
  })

  test('the same address keeps its key, and an empty one takes it away', async () => {
    const f = fake()
    w = new World()
    const admin = await w.admin()
    await run(admin, { do: 'model-save', url: f.url, name: 'm', key: KEY, think: false })
    expect((await run(admin, { do: 'model-save', url: f.url, name: 'm2', think: true })).data.model).toMatchObject({ name: 'm2', hasKey: true })
    expect((await run(admin, { do: 'model-save', url: f.url, name: 'm2', key: '', think: true })).data.model.hasKey).toBe(false)
  })

  test('no key over plain HTTP, except on this computer', async () => {
    const f = fake()
    w = new World()
    const admin = await w.admin()
    const wifi = { origin: 'http://192.168.1.5:8080', host: '192.168.1.5:8080' }
    const draft = { url: f.url, name: 'm', think: false }
    for (const command of ['model-list', 'model-try', 'model-save']) {
      const res = await run(admin, { do: command, ...draft, key: KEY }, wifi)
      expect([res.status, res.data.code]).toEqual([403, 'not-safe'])
    }
    expect(f.seen).toEqual([])
    expect((await run(admin, { do: 'model-save', ...draft }, wifi)).status).toBe(200)
  })

  test("what's in the configuration wins, and can't be changed here", async () => {
    const f = fake()
    w = new World({ model: connect({ baseUrl: 'https://me:hidden@box.example/v1', model: 'from-env', key: KEY }) })
    const admin = await w.admin()
    const look = await run(admin, { do: 'look' })
    expect(look.data.model).toMatchObject({ name: 'from-env', url: 'https://box.example/v1', fixed: true })
    expect(look.text).not.toContain('hidden')
    for (const command of [{ do: 'model-save', url: f.url, name: 'm', think: false }, { do: 'model-forget' }]) {
      expect(await run(admin, command)).toMatchObject({ status: 409, data: { code: 'fixed' } })
    }
  })

  test('forgetting it leaves nothing of the key on the disk', async () => {
    const f = fake()
    w = new World()
    const admin = await w.admin()
    const onDisk = () => readdirSync(w.dir).filter((n) => n.startsWith('test.sqlite')).some((n) => readFileSync(join(w.dir, n)).includes(KEY))
    await run(admin, { do: 'model-save', url: f.url, name: 'm', key: KEY, think: false })
    expect(onDisk()).toBe(true)
    await run(admin, { do: 'model-save', url: f.url, name: 'm', key: 'another', think: false })
    expect(onDisk()).toBe(false)
    await run(admin, { do: 'model-save', url: f.url, name: 'm', key: KEY, think: false })
    expect((await run(admin, { do: 'model-forget' })).data.model).toMatchObject({ name: null, url: null, hasKey: false })
    expect(onDisk()).toBe(false)
    expect((await run(admin, { do: 'test-model' })).data.sample).toBeNull()
  })

  // Bun closes a quiet connection after 10 seconds, unless it's told to wait.
  test('a slow model gets its full time', async () => {
    const f = fake({ slowMs: 12_000 })
    w = new World()
    const admin = await w.admin()
    const draft = { url: f.url, name: 'm', think: true }
    await run(admin, { do: 'model-save', ...draft })
    const [tried, tested] = await Promise.all([run(admin, { do: 'model-try', ...draft }), run(admin, { do: 'test-model' })])
    expect(tried.data).toMatchObject({ sample: 'Кой закъснява винаги?' })
    expect(tested.data).toMatchObject({ sample: 'Кой закъснява винаги?' })
  }, 25_000)

  test('a server that never stops talking is cut off', async () => {
    let sent = 0
    const endless = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch: () =>
        new Response(
          new ReadableStream({
            async pull(c) {
              c.enqueue(new Uint8Array(1024 * 1024).fill(32))
              sent++
              await Bun.sleep(1)
            },
          }),
        ),
    })
    fakes.push({ url: '', seen: [], stop: () => void endless.stop(true) })
    w = new World()
    const admin = await w.admin()
    const url = `http://127.0.0.1:${endless.port}/v1`
    expect((await run(admin, { do: 'model-list', url })).data).toEqual({ why: 'not-json' })
    expect((await run(admin, { do: 'model-try', url, name: 'm', think: true })).data).toMatchObject({ sample: null, why: 'not-json' })
    expect(sent).toBeLessThan(100)
  }, 60_000)

  test('nonsense is turned down', async () => {
    w = new World()
    const admin = await w.admin()
    for (const command of [
      { do: 'model-save', url: 'http://box', name: '', think: false },
      { do: 'model-save', url: 'http://box', name: 'm', key: 'two\nlines', think: false },
      { do: 'model-save', url: 'http://box', name: 'm' },
      { do: 'model-save', url: 'nonsense at all', name: 'm', think: false },
    ])
      expect((await run(admin, command)).status).toBe(400)
  })
})
