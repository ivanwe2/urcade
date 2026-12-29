export type ModelConfig = {
  /** Ends in /v1, with or without a slash after it. */
  baseUrl: string
  model: string
  key?: string
  /** Merged into the request body, for things like chat_template_kwargs. */
  extra?: Record<string, unknown>
  /** 'words' puts the schema into the instructions, for servers that don't know schemas. */
  format?: 'schema' | 'words'
  /** Nothing but the question, for servers that turn down any setting. The schema goes into the instructions. */
  bare?: boolean
}

export type ModelAsk = { system: string; input: unknown; schema: unknown; ms: number }

export type ModelFailure = 'timeout' | 'unreachable' | 'http' | 'empty' | 'cut-off' | 'not-json'

export type ModelReply =
  | { ok: true; data: unknown; ms: number }
  | { ok: false; why: ModelFailure; status?: number; ms: number }

/** One request, one answer. The engine decides whether to try again. */
export async function askModel(config: ModelConfig, ask: ModelAsk): Promise<ModelReply> {
  const started = Date.now()
  const fail = (why: ModelFailure, status?: number): ModelReply =>
    status === undefined ? { ok: false, why, ms: Date.now() - started } : { ok: false, why, status, ms: Date.now() - started }

  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (config.key) headers.authorization = `Bearer ${config.key}`

  // Serializing can throw on a circular value or a BigInt, in the input, the
  // schema or extra. That is a bad request, not a dead server, so it must not
  // reach the fetch try below, where it would be misreported as unreachable.
  let payload: string
  try {
    const inputJson = JSON.stringify(ask.input)
    if (typeof inputJson !== 'string') return fail('not-json')
    const inWords = config.format === 'words' || config.bare
    const body = {
      model: config.model,
      messages: [
        { role: 'system', content: inWords ? `${ask.system}\n\nReply only with JSON that fits this schema: ${JSON.stringify(ask.schema)}` : ask.system },
        { role: 'user', content: inputJson },
      ],
      stream: false,
      ...(config.bare
        ? {}
        : {
            // Answers are short, but some models think out loud first. `ms` is the real limit.
            max_tokens: 4000,
            temperature: 0.9,
            response_format: inWords ? { type: 'json_object' } : { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema: ask.schema } },
          }),
      ...config.extra,
    }
    payload = JSON.stringify(body)
  } catch {
    return fail('not-json')
  }

  // One signal covers the request and the body, so a slow body still times out.
  const signal = AbortSignal.timeout(ask.ms)

  let res: Response
  try {
    // Not following a redirect: it would take the key somewhere nobody has chosen.
    res = await fetch(url, { method: 'POST', headers, body: payload, signal, redirect: 'manual' })
  } catch (err) {
    return fail(isTimeout(err) ? 'timeout' : 'unreachable')
  }

  if (res.status < 200 || res.status > 299) {
    // Drain so the connection can be reused, but never keep the text.
    await res.body?.cancel().catch(() => {})
    return fail('http', res.status)
  }

  let text: string | null
  try {
    text = await readText(res, MAX_REPLY)
  } catch (err) {
    return fail(isTimeout(err) ? 'timeout' : 'unreachable')
  }
  if (text === null) return fail('not-json')

  let envelope: unknown
  try {
    envelope = JSON.parse(text)
  } catch {
    return fail('not-json')
  }

  const choice = firstChoice(envelope)
  if (!choice) return fail('not-json')
  if (choice.finish_reason === 'length') return fail('cut-off')

  const content = choice.content
  if (typeof content !== 'string') return fail('empty')

  // Blank is judged after stripping, so a lone think block or empty fence is empty too.
  const cleaned = clean(content)
  if (cleaned === '') return fail('empty')

  try {
    return { ok: true, data: JSON.parse(cleaned), ms: Date.now() - started }
  } catch {
    return fail('not-json')
  }
}

/** Our longest answer is a few lines, but a model may think out loud before it. */
const MAX_REPLY = 1024 * 1024

/** The body as text, or null when it's longer than that. A broken server mustn't fill our memory. */
export async function readText(res: Response, max: number): Promise<string | null> {
  if (!res.body) return ''
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  // Leaving the loop early also ends the download.
  for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength
    if (size > max) return null
    text += decoder.decode(part, { stream: true })
  }
  return text + decoder.decode()
}

function isTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
}

type Choice = { content: unknown; finish_reason: unknown }

function firstChoice(envelope: unknown): Choice | null {
  if (typeof envelope !== 'object' || envelope === null) return null
  const choices = (envelope as { choices?: unknown }).choices
  if (!Array.isArray(choices)) return null
  const first = choices[0]
  if (typeof first !== 'object' || first === null) return null
  const message = (first as { message?: unknown }).message
  const content = typeof message === 'object' && message !== null ? (message as { content?: unknown }).content : undefined
  return { content, finish_reason: (first as { finish_reason?: unknown }).finish_reason }
}

/** Models wrap JSON in a code fence or think out loud first. Strip both, once. */
function clean(content: string): string {
  // The fence may sit outside the think block or inside it, so try both orders.
  return stripFence(stripThink(stripFence(content.trim()))).trim()
}

function stripThink(text: string): string {
  // First closing tag only: a later one may be data inside the JSON payload.
  const end = text.indexOf('</think>')
  return end === -1 ? text : text.slice(end + '</think>'.length)
}

function stripFence(text: string): string {
  const fence = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?```$/.exec(text.trim())
  return fence ? (fence[1] ?? '') : text
}
