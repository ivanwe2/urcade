import { z, type Lang } from '@urcade/sdk'
import { askModel, readText, type ModelAsk, type ModelConfig, type ModelFailure, type ModelReply } from './model.ts'
import type { Store } from './store.ts'

/** A model that's ready to be asked. */
export type Asker = {
  name: string
  url?: string
  ask: (ask: ModelAsk) => Promise<{ ok: true; data: unknown; ms: number } | { ok: false; why: string; status?: number; ms: number }>
}

export type ModelStatus = { ok: boolean; why?: string; status?: number; ms: number; at: number }

/** Without `key`: the one that's saved for this address, if any. An empty one means none. */
export type Draft = { url: string; name: string; key?: string | undefined; think: boolean }

type Failed = { why: ModelFailure | 'bad-url'; status?: number }

const isLocal = (host: string) => host === 'localhost' || host === '[::1]' || host.startsWith('127.')

/** What somebody typed or pasted, as an address that ends in /v1 or whatever the provider uses. null when it's none. */
export function cleanUrl(typed: string): string | null {
  let text = typed.trim()
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    // Names without a dot and bare numbers are at home, where nobody has a certificate.
    const host = text.split(/[/:]/)[0]!
    text = `${/^[\d.]+$/.test(host) || !host.includes('.') ? 'http' : 'https'}://${text}`
  }
  if (!URL.canParse(text)) return null
  const url = new URL(text)
  if (!/^https?:$/.test(url.protocol) || !url.hostname || url.username || url.password) return null
  const path = url.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '')
  return url.origin + (path || '/v1')
}

/** From inside a container, "localhost" is the container. People mean the computer it runs on. */
function reachable(url: string, thisComputer: string | undefined): string {
  if (!thisComputer || !URL.canParse(url)) return url
  const parsed = new URL(url)
  if (!isLocal(parsed.hostname)) return url
  parsed.hostname = thisComputer
  return parsed.href.replace(/\/+$/, '')
}

/** Thinking takes longer than a round. Every kind of server has its own switch for it. */
function dontThink(url: string): Record<string, unknown> {
  const { hostname, port } = new URL(url)
  if (hostname === 'openrouter.ai') return { reasoning: { enabled: false } }
  if (hostname === 'api.deepseek.com') return { thinking: { type: 'disabled' } }
  if (port === '11434') return { reasoning_effort: 'none' } // Ollama
  return { chat_template_kwargs: { enable_thinking: false } } // llama.cpp, vLLM, LM Studio
}

/**
 * "OpenAI-compatible" means something else everywhere: some servers turn down a field they don't know,
 * others know no schemas. So there are a few ways to ask, the best one first.
 */
function waysToAsk(config: ModelConfig, think: boolean | undefined): Partial<ModelConfig>[] {
  const url = config.baseUrl
  const plain: Partial<ModelConfig>[] = [{}, { format: 'words' }, { bare: true }]
  if (think !== false || !URL.canParse(url)) return plain
  const extra = { ...dontThink(url), ...config.extra }
  const ways = [{ extra }, { extra, format: 'words' as const }, ...plain]
  // DeepSeek says yes to a schema and then doesn't keep to it.
  return new URL(url).hostname === 'api.deepseek.com' ? ways.filter((w) => w.format === 'words') : ways
}

/** `think: false` asks the model not to think first. Left out, nothing is said about it. */
export function connect(config: ModelConfig & { think?: boolean }, thisComputer?: string): Asker {
  const { think, ...rest } = config
  const ways = waysToAsk(rest, think)
  const target = { ...rest, baseUrl: reachable(rest.baseUrl, thisComputer) }
  let best = 0
  /** Once a way has worked, a refusal is about that one question. Trying others could only make things slower. */
  let proven = false
  return {
    name: rest.model,
    url: rest.baseUrl,
    async ask(request) {
      const started = Date.now()
      const spent = () => Date.now() - started
      for (let i = best; ; i++) {
        const reply: ModelReply = await askModel({ ...target, ...ways[i] }, { ...request, ms: Math.max(1, request.ms - spent()) })
        const refused = !reply.ok && reply.why === 'http' && (reply.status === 400 || reply.status === 422)
        if (refused && !proven && i + 1 < ways.length) continue
        if (reply.ok || (reply.why !== 'http' && reply.why !== 'unreachable')) best = i
        if (reply.ok) proven = true
        return { ...reply, ms: spent() }
      }
    },
  }
}

/** A big provider's list has hundreds of models, each with a page about itself. */
const MAX_LIST = 16 * 1024 * 1024

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

const authorization = (key: string | undefined): Record<string, string> => (key ? { authorization: `Bearer ${key}` } : {})

async function listModels(baseUrl: string, key: string | undefined, ms = 8000): Promise<{ models: string[] } | Failed> {
  try {
    const res = await fetch(`${baseUrl}/models`, { headers: authorization(key), redirect: 'manual', signal: AbortSignal.timeout(ms) })
    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      return { why: 'http', status: res.status }
    }
    const text = await readText(res, MAX_LIST)
    const parsed = z.object({ data: z.array(z.object({ id: z.string() })) }).safeParse(text === null ? null : parse(text))
    if (!parsed.success) return { why: 'not-json' }
    // Embedding models turn text into numbers. They can't talk.
    const models = parsed.data.data.map((m) => m.id).filter((id) => id.length <= 200 && !/embed|rerank/i.test(id))
    return { models: [...new Set(models)].sort().slice(0, 1000) }
  } catch (e) {
    return { why: e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'unreachable' }
  }
}

/** Where Ollama, LM Studio, llama.cpp and vLLM usually are. */
const USUAL_PORTS = [11434, 1234, 8080, 8000]

const SETTING = 'model'
const ON = 'model-on'
const saved = z.object({ url: z.string(), name: z.string(), key: z.string().optional(), think: z.boolean() })
type Saved = z.infer<typeof saved>

/**
 * The AI model an admin has chosen. The key goes in and never comes out again: not to the page,
 * not to the log, and not to another address than the one it was typed for.
 */
export class ModelSetup {
  private readonly store: Store
  /** From the server's configuration. It wins, and can't be changed from the page. */
  private readonly given: Asker | undefined
  private readonly thisComputer: string | undefined
  private readonly now: () => number
  private chosen: Asker | null = null
  private last: ModelStatus | null = null

  constructor(o: { store: Store; given?: Asker | undefined; thisComputer?: string | undefined; now: () => number }) {
    this.store = o.store
    this.given = o.given
    this.thisComputer = o.thisComputer
    this.now = o.now
    this.use(this.saved())
  }

  private saved(): Saved | null {
    const parsed = saved.safeParse(this.store.setting(SETTING))
    return parsed.success ? parsed.data : null
  }

  private use(s: Saved | null): void {
    this.last = null
    this.chosen = s && this.connect(s)
  }

  private connect(s: Saved): Asker {
    return connect({ baseUrl: s.url, model: s.name, think: s.think, ...(s.key ? { key: s.key } : {}) }, this.thisComputer)
  }

  private get current(): Asker | null {
    return this.given ?? this.chosen
  }

  get fixed(): boolean {
    return this.given !== undefined
  }

  get ready(): boolean {
    return this.current !== null
  }

  private get on(): boolean {
    return this.current !== null && this.store.setting<boolean>(ON) !== false
  }

  turn(on: boolean): void {
    this.store.setSetting(ON, on)
  }

  /** For the admin page. */
  show() {
    const s = this.fixed ? null : this.saved()
    return {
      name: this.current?.name ?? null,
      url: s?.url ?? withoutSecrets(this.given?.url),
      hasKey: Boolean(s?.key),
      think: s?.think ?? false,
      fixed: this.fixed,
      on: this.on,
      last: this.last,
    }
  }

  /** What the model says, or null. The games go on either way. */
  async ask(request: ModelAsk): Promise<unknown> {
    const model = this.current
    if (!model || !this.on) return null
    const reply = await safely(model, request)
    // An answer from before the model was changed says nothing about the new one.
    if (model === this.current) this.last = { ...withoutData(reply), at: this.now() }
    return reply.ok ? reply.data : null
  }

  private keyFor(url: string, typed: string | undefined): string | undefined {
    if (typed !== undefined) return typed || undefined
    const s = this.saved()
    return s?.url === url ? s.key : undefined
  }

  private complete(d: Draft): Saved | null {
    const url = cleanUrl(d.url)
    if (!url) return null
    const key = this.keyFor(url, d.key)
    return { url, name: d.name, think: d.think, ...(key ? { key } : {}) }
  }

  async list(typed: string, key: string | undefined): Promise<{ url: string; models: string[] } | Failed> {
    const url = cleanUrl(typed)
    if (!url) return { why: 'bad-url' }
    const found = await listModels(reachable(url, this.thisComputer), this.keyFor(url, key))
    return 'models' in found ? { url, models: found.models } : found
  }

  /** Looks for models on the computer the hub runs on. */
  async find(): Promise<{ url: string; models: string[] }[]> {
    const looks = USUAL_PORTS.map(async (port) => {
      const url = `http://localhost:${port}/v1`
      const found = await listModels(reachable(url, this.thisComputer), undefined, 1500)
      return 'models' in found && found.models.length > 0 ? [{ url, models: found.models }] : []
    })
    return (await Promise.all(looks)).flat()
  }

  /** One question with a model that isn't saved yet. */
  async try(d: Draft, lang: Lang): Promise<{ sample: string | null; ms: number; why?: string; status?: number }> {
    const s = this.complete(d)
    if (!s) return { sample: null, ms: 0, why: 'bad-url' }
    const reply = await safely(this.connect(s), sampleAsk(lang))
    if (!reply.ok) return { sample: null, ms: reply.ms, why: reply.why, ...(reply.status === undefined ? {} : { status: reply.status }) }
    const sample = readSample(reply.data)
    return { sample, ms: reply.ms, ...(sample ? {} : { why: 'not-json' }) }
  }

  save(d: Draft): boolean {
    const s = this.complete(d)
    if (!s) return false
    this.store.setSetting(SETTING, s)
    this.turn(true)
    this.use(s)
    return true
  }

  forget(): void {
    this.store.setSetting(SETTING, null)
    this.use(null)
  }
}

export function sampleAsk(lang: Lang): ModelAsk {
  const system = `Write one short, cheeky question for a group of friends at a party, in ${lang === 'bg' ? 'Bulgarian' : 'English'}. Reply as JSON.`
  return { system, input: {}, schema: z.toJSONSchema(z.object({ question: z.string() })), ms: 30_000 }
}

export function readSample(data: unknown): string | null {
  const parsed = z.object({ question: z.string().trim().min(1) }).safeParse(data)
  return parsed.success ? parsed.data.question.slice(0, 200) : null
}

async function safely(model: Asker, request: ModelAsk): ReturnType<Asker['ask']> {
  try {
    return await model.ask(request)
  } catch {
    return { ok: false, why: 'unreachable', ms: 0 }
  }
}

function withoutData(r: Awaited<ReturnType<Asker['ask']>>): Omit<ModelStatus, 'at'> {
  if (r.ok) return { ok: true, ms: r.ms }
  return { ok: false, why: r.why, ms: r.ms, ...(r.status === undefined ? {} : { status: r.status }) }
}

/** Somebody may have put a password into the address. */
function withoutSecrets(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null
  const { origin, pathname } = new URL(url)
  return origin + pathname
}
