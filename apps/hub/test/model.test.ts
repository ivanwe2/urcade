import { afterEach, expect, test } from 'bun:test'
import { askModel, type ModelAsk, type ModelConfig } from '../src/model.ts'

const schema = {
  type: 'object',
  properties: { a: { type: 'string' } },
  required: ['a'],
  additionalProperties: false,
}

type Seen = { path: string; headers: Headers; body: any }

const servers: { stop(force?: boolean): unknown }[] = []

/** A fake OpenAI-compatible server on a free port. */
function serve(handler: (body: any) => Response | Promise<Response>) {
  const seen: Seen[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const body = await req.json().catch(() => null)
      seen.push({ path: new URL(req.url).pathname, headers: req.headers, body })
      return handler(body)
    },
  })
  servers.push(server)
  return { seen, baseUrl: `http://127.0.0.1:${server.port}/v1` }
}

afterEach(() => {
  for (const s of servers.splice(0)) s.stop(true)
})

function chat(content: string | null, finish = 'stop'): Response {
  return Response.json({
    choices: [{ message: content === null ? {} : { role: 'assistant', content }, finish_reason: finish }],
  })
}

function ask(over: Partial<ModelAsk> = {}): ModelAsk {
  return { system: 'be brief', input: { q: 1 }, schema, ms: 1000, ...over }
}

function config(baseUrl: string, over: Partial<ModelConfig> = {}): ModelConfig {
  return { baseUrl, model: 'm1', ...over }
}

test('posts to /chat/completions with or without a trailing slash', async () => {
  for (const suffix of ['', '/']) {
    const { seen, baseUrl } = serve(() => chat('{"a":"hi"}'))
    const reply = await askModel(config(baseUrl + suffix, { key: 'sk-test' }), ask())
    expect(reply.ok).toBe(true)
    expect(seen).toHaveLength(1)
    expect(seen[0]!.path).toBe('/v1/chat/completions')
    expect(seen[0]!.headers.get('authorization')).toBe('Bearer sk-test')
    expect(seen[0]!.headers.get('content-type')).toContain('application/json')
    expect(seen[0]!.body).toEqual({
      model: 'm1',
      messages: [
        { role: 'system', content: 'be brief' },
        { role: 'user', content: '{"q":1}' },
      ],
      max_tokens: 4000,
      temperature: 0.9,
      stream: false,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'reply', strict: true, schema },
      },
    })
  }
})

test('sends no authorization header without a key', async () => {
  const { seen, baseUrl } = serve(() => chat('{"a":"hi"}'))
  await askModel(config(baseUrl), ask())
  expect(seen[0]!.headers.get('authorization')).toBeNull()
})

test('extra is merged into the body', async () => {
  const { seen, baseUrl } = serve(() => chat('{"a":"hi"}'))
  await askModel(config(baseUrl, { extra: { chat_template_kwargs: { think: false } } }), ask())
  expect(seen[0]!.body.chat_template_kwargs).toEqual({ think: false })
  expect(seen[0]!.body.model).toBe('m1')
})

test('returns the parsed reply and how long it took', async () => {
  const { baseUrl } = serve(() => chat('{"a":"hi"}'))
  const reply = await askModel(config(baseUrl), ask())
  expect(reply).toEqual({ ok: true, data: { a: 'hi' }, ms: expect.any(Number) })
  expect(reply.ms).toBeGreaterThanOrEqual(0)
})

test('a status outside 200-299 is http with the status', async () => {
  for (const status of [400, 429, 500]) {
    const { seen, baseUrl } = serve(() => new Response('nope', { status }))
    const reply = await askModel(config(baseUrl), ask())
    expect(reply.ok).toBe(false)
    if (reply.ok) return
    expect(reply.why).toBe('http')
    expect(reply.status).toBe(status)
    expect(seen).toHaveLength(1)
  }
})

test('no connection is unreachable', async () => {
  const probe = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('') })
  const port = probe.port
  probe.stop(true)
  const reply = await askModel(config(`http://127.0.0.1:${port}/v1`), ask())
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('unreachable')
  expect(reply.status).toBeUndefined()
})

test('a slow server is a timeout', async () => {
  const { seen, baseUrl } = serve(async () => {
    await Bun.sleep(40)
    return chat('{"a":"hi"}')
  })
  const reply = await askModel(config(baseUrl), ask({ ms: 10 }))
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('timeout')
  expect(seen).toHaveLength(1)
})

test('a slow body is a timeout too', async () => {
  const { baseUrl } = serve(
    () =>
      new Response(
        new ReadableStream({
          async start(controller) {
            controller.enqueue(new TextEncoder().encode('{"choices":'))
            await Bun.sleep(40)
            controller.enqueue(new TextEncoder().encode('[]}'))
            controller.close()
          },
        }),
        { headers: { 'content-type': 'application/json' } },
      ),
  )
  const reply = await askModel(config(baseUrl), ask({ ms: 10 }))
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('timeout')
})

test('missing or blank content is empty', async () => {
  for (const content of [null, '', '   \n ']) {
    const { baseUrl } = serve(() => chat(content))
    const reply = await askModel(config(baseUrl), ask())
    expect(reply.ok).toBe(false)
    if (reply.ok) return
    expect(reply.why).toBe('empty')
  }
})

test('content blank after stripping fence or think block is empty', async () => {
  for (const content of ['<think>hmm</think>', '```json\n```']) {
    const { baseUrl } = serve(() => chat(content))
    const reply = await askModel(config(baseUrl), ask())
    expect(reply.ok).toBe(false)
    if (reply.ok) return
    expect(reply.why).toBe('empty')
  }
})

test('finish_reason length is cut-off', async () => {
  const { baseUrl } = serve(() => chat('{"a":"hi', 'length'))
  const reply = await askModel(config(baseUrl), ask())
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('cut-off')
})

test('a body that is not JSON is not-json', async () => {
  const { baseUrl } = serve(() => new Response('<html>oops</html>', { status: 200 }))
  const reply = await askModel(config(baseUrl), ask())
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('not-json')
})

test('content that is not JSON is not-json', async () => {
  const { baseUrl } = serve(() => chat('sure, here you go'))
  const reply = await askModel(config(baseUrl), ask())
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('not-json')
})

test('one surrounding code fence is removed', async () => {
  for (const content of ['```json\n{"a":"hi"}\n```', '```\n{"a":"hi"}\n```', '```json {"a":"hi"}```']) {
    const { baseUrl } = serve(() => chat(content))
    const reply = await askModel(config(baseUrl), ask())
    expect(reply.ok).toBe(true)
    if (!reply.ok) return
    expect(reply.data).toEqual({ a: 'hi' })
  }
})

test('a think block is removed', async () => {
  for (const content of [
    '<think>hmm</think>{"a":"hi"}',
    '<think>hmm</think>\n```json\n{"a":"hi"}\n```',
    '```json\n<think>hmm</think>\n{"a":"hi"}\n```',
  ]) {
    const { baseUrl } = serve(() => chat(content))
    const reply = await askModel(config(baseUrl), ask())
    expect(reply.ok).toBe(true)
    if (!reply.ok) return
    expect(reply.data).toEqual({ a: 'hi' })
  }
})

test('a closing think tag inside the JSON payload is kept', async () => {
  const { baseUrl } = serve(() => chat('<think>hmm</think>{"a":"x </think> y"}'))
  const reply = await askModel(config(baseUrl), ask())
  expect(reply.ok).toBe(true)
  if (!reply.ok) return
  expect(reply.data).toEqual({ a: 'x </think> y' })
})

test('a failure holds no key, prompt or reply text', async () => {
  const secret = 'sk-very-secret'
  const prompt = 'the secret prompt'
  const said = 'the secret reply'
  const { baseUrl } = serve(() => chat(said))
  const reply = await askModel(config(baseUrl, { key: secret }), ask({ system: prompt }))
  expect(reply.ok).toBe(false)
  const text = JSON.stringify(reply)
  expect(text).not.toContain(secret)
  expect(text).not.toContain(prompt)
  expect(text).not.toContain(said)
  expect(Object.keys(reply).sort()).toEqual(['ms', 'ok', 'why'])
})

test('a circular input returns a failure instead of throwing', async () => {
  const { seen, baseUrl } = serve(() => chat('{"a":"hi"}'))
  const input: Record<string, unknown> = {}
  input.self = input
  const reply = await askModel(config(baseUrl), ask({ input }))
  expect(reply.ok).toBe(false)
  if (reply.ok) return
  expect(reply.why).toBe('not-json')
  expect(typeof reply.ms).toBe('number')
  expect(seen).toHaveLength(0)
})

test('a circular or BigInt schema or extra returns a failure instead of throwing', async () => {
  const circular: Record<string, unknown> = {}
  circular.self = circular
  const cases: { askOver: Partial<ModelAsk>; configOver: Partial<ModelConfig> }[] = [
    { askOver: { input: 10n }, configOver: {} },
    { askOver: { schema: circular }, configOver: {} },
    { askOver: { schema: { n: 10n } }, configOver: {} },
    { askOver: {}, configOver: { extra: { n: 10n } } },
    { askOver: {}, configOver: { extra: { loop: circular } } },
  ]
  for (const { askOver, configOver } of cases) {
    const { seen, baseUrl } = serve(() => chat('{"a":"hi"}'))
    const reply = await askModel(config(baseUrl, configOver), ask(askOver))
    expect(reply.ok).toBe(false)
    if (reply.ok) return
    expect(reply.why).toBe('not-json')
    expect(seen).toHaveLength(0)
  }
})
