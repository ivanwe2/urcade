import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { clientMessage, type Games, type ServerMessage } from '@urcade/engine'
import { z, type Lang } from '@urcade/sdk'
import type { ServerWebSocket } from 'bun'
import type { Proxy, Waiting } from './address.ts'
import { Admins } from './admin.ts'
import { Agents } from './agents.ts'
import { Bucket, Limit } from './limits.ts'
import { answerMcp } from './mcp.ts'
import { ModelSetup, readSample, sampleAsk, type Asker } from './model-setup.ts'
import { Rooms, type Phone } from './rooms.ts'
import { hashKey, isKey, newKey, readCookie, writeCookie } from './secrets.ts'
import type { Store } from './store.ts'

export type HubOptions = {
  port: number
  hostname?: string
  /** The built web app. */
  webDir: string
  store: Store
  games: Games
  /** Not in the lobby, unless this hub is for development. */
  hidden?: readonly string[]
  /** A model from the server's configuration. Without one, an admin can choose one on the page. */
  model?: Asker
  /** What "localhost" means to people when the hub runs in a container. */
  thisComputer?: string
  /** The public address, when it works. */
  address?: () => string | null
  /** One that phones can't use yet. */
  waiting?: () => Waiting | null
  /** How phones get here, when this program can change it. */
  way?: { show(): WayView; set(way: Way): Promise<void> }
  /** Which of our own tunnels this connection comes from, so the right header can be believed. */
  proxy?: (ip: string) => Proxy
  now?: () => number
  /** How long a connection may stay outside of a room. */
  enterMs?: number
  log?: (line: string) => void
}

/** Through a tunnel and the internet, or only over the network at home. */
export type Way = 'internet' | 'wifi'
export type WayView = {
  now: Way
  /** missing: the tunnel's program isn't there. trouble: it doesn't get through, and tries again. */
  internet: 'off' | 'starting' | 'on' | 'missing' | 'trouble'
  /** Whether this computer is in a network at all. */
  wifi: boolean
}

/** Where people can come in. */
export type Door = { url: string; close(): Promise<void> }

export type Hub = {
  url: URL
  /**
   * One more way in, next to the front door. `from` says whose header about the visitor's address to believe
   * at this one, so nobody else can use it.
   */
  listen(at: { hostname: string; port: number; from?: Proxy }): Door
  rooms: Rooms
  admins: Admins
  model: ModelSetup
  /** Tells every phone, after the public address has changed. */
  addressChanged(): void
  stop(): Promise<void>
}

type At = { hostname: string; port: number; from?: Proxy }
type Conn = { device: string; ip: string; phone: Phone | null; bucket: Bucket; idle?: ReturnType<typeof setTimeout> }

const MINUTE = 60_000
/** A move can be a drawing. Everything else is short. */
const MAX_MOVE = 32 * 1024
const MAX_MESSAGE = 4096
const MAX_BODY = 4096
/** A party of twenty shares one address, so these are generous per address and firm in total. */
const WRONG_CODES = { perAddress: 60, all: 600, window: 10 * MINUTE }
const MAX_CONNECTIONS = 300
/** A big party behind one address, with a second tab here and there. */
const MAX_PER_ADDRESS = 80
/** A phone goes into a room right away. Whoever doesn't is only taking up space. */
const ENTER_MS = 10_000

const securityHeaders = {
  'content-security-policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}

function reply(body: BodyInit | null, status: number, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...securityHeaders, ...headers } })
}

function json(value: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return reply(JSON.stringify(value), status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers })
}

/** The file a URL path points to, or null when it would leave the folder. */
function fileFor(webDir: string, pathname: string): string | null {
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (path.includes('\0') || path.includes('\\')) return null
  const file = resolve(webDir, `.${path}`)
  return file.startsWith(webDir + sep) ? file : null
}

/** The browser runs on the same computer as the hub, so nothing goes over a network. */
const isThisComputer = (origin: URL) => ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)

/** The page that sent this request, if it's one of ours. Browsers set `Origin` themselves, a page can't fake it. */
function ownOrigin(req: Request): URL | null {
  const origin = req.headers.get('origin')
  if (!origin || !URL.canParse(origin)) return null
  const url = new URL(origin)
  return /^https?:$/.test(url.protocol) && url.host === req.headers.get('host') ? url : null
}

const lang = z.enum(['bg', 'en'])
const modelUrl = z.string().max(300)
/** It ends up in a header, so nothing but plain characters. */
const modelKey = z.string().trim().max(500).regex(/^[\x21-\x7e]*$/).optional()
const draft = { url: modelUrl, name: z.string().trim().min(1).max(200), key: modelKey, think: z.boolean() }

const adminCommand = z.discriminatedUnion('do', [
  z.object({ do: z.literal('look') }),
  z.object({ do: z.literal('open'), lang }),
  z.object({ do: z.literal('close'), room: z.string().max(12) }),
  z.object({ do: z.literal('game'), game: z.string().max(40), on: z.boolean() }),
  z.object({ do: z.literal('model'), on: z.boolean() }),
  z.object({ do: z.literal('test-model'), lang: lang.optional() }),
  z.object({ do: z.literal('model-find') }),
  z.object({ do: z.literal('model-list'), url: modelUrl, key: modelKey }),
  z.object({ do: z.literal('model-try'), ...draft, lang: lang.optional() }),
  z.object({ do: z.literal('model-save'), ...draft }),
  z.object({ do: z.literal('model-forget') }),
  z.object({ do: z.literal('pair') }),
  z.object({ do: z.literal('way'), way: z.enum(['internet', 'wifi']) }),
])

export function startHub(options: HubOptions): Hub {
  const webDir = resolve(options.webDir)
  const now = options.now ?? Date.now
  const log = options.log ?? console.log
  const { store, games } = options
  const hidden = options.hidden ?? []
  const admins = new Admins(store)
  const wrongHere = new Limit(WRONG_CODES.perAddress, WRONG_CODES.window)
  const wrongAll = new Limit(WRONG_CODES.all, WRONG_CODES.window)
  /**
   * Keys of AI agents that aren't good. Counted apart from the codes people type: an agent whose room
   * is gone goes on asking, and must not keep out the people it shares an address with.
   */
  const wrongKeys = new Limit(WRONG_CODES.perAddress, WRONG_CODES.window)
  const newDevices = new Limit(200, 10 * MINUTE)
  const connections = new Map<string, number>()
  let open = 0

  const off = () => store.setting<string[]>('games-off') ?? []
  const model = new ModelSetup({ store, given: options.model, thisComputer: options.thisComputer, now })
  const address = () => options.address?.() ?? null
  const waiting = () => options.waiting?.() ?? null

  const rooms = new Rooms({
    store,
    games,
    now,
    ask: (request) => model.ask(request),
    address,
    waiting: () => waiting() !== null,
    mayHost: (device) => admins.is(device),
    isOn: (game) => Object.hasOwn(games, game) && !hidden.includes(game) && !off().includes(game),
    log,
  })
  rooms.load()

  /** Phones reload when the page they have is from an older version. */
  const version = () => {
    try {
      return createHash('sha256').update(readFileSync(resolve(webDir, 'index.html'))).digest('hex').slice(0, 12)
    } catch {
      return 'none'
    }
  }
  const build = version()

  const agents = new Agents({ rooms, games, now, version: build })
  const agentBuckets = new Map<string, Bucket>()

  /** An AI agent's seat. The secret is in the address, because every agent can be given an address. */
  async function mcp(req: Request, key: string, ip: string): Promise<Response> {
    // Agents aren't browsers. A page that calls this isn't one of ours.
    if (req.headers.has('origin') && !ownOrigin(req)) return json({ code: 'wrong-origin' }, 403)
    if (req.method !== 'POST') return json({ code: 'no' }, 405)
    const time = now()
    const device = isKey(key) ? hashKey(key) : null
    const server = device && agents.serverFor(device)
    if (!device || !server) {
      // Only wrong keys count. An agent that plays isn't kept out by somebody who's guessing.
      if (wrongKeys.full(ip, time)) return json({ code: 'slow-down' }, 429)
      wrongKeys.add(ip, time)
      return json({ code: 'no-seat' }, 404)
    }
    const bucket = agentBuckets.get(device) ?? new Bucket(5, 20, time)
    if (agentBuckets.size > 1000) agentBuckets.clear()
    agentBuckets.set(device, bucket)
    if (!bucket.take(time)) return json({ code: 'slow-down' }, 429)
    const answer = await answerMcp(server, req.headers, await body(req, MAX_MOVE))
    return answer.body === null ? reply(null, answer.status) : json(answer.body, answer.status)
  }

  const heartbeat = setInterval(() => {
    if (rooms.anyPlaying) store.touch(now())
  }, 1000)

  function clientIp(req: Request, direct: string, from: Proxy): string {
    switch (from) {
      case 'cloudflare':
        return req.headers.get('cf-connecting-ip') ?? direct
      case 'proxy':
        // The last address in the list is the one our own proxy added. The others can be made up.
        return req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || direct
      default:
        return direct
    }
  }

  async function page(): Promise<Response> {
    const index = Bun.file(resolve(webDir, 'index.html'))
    if (!(await index.exists())) return reply('The web app is not built yet: bun run build', 503)
    return reply(index, 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
  }

  const gameList = () =>
    Object.values(games)
      .filter((g) => !hidden.includes(g.id))
      .map((g) => ({ id: g.id, name: g.name, players: g.players, options: g.options ?? {}, on: !off().includes(g.id) }))

  function overview() {
    const wait = waiting()
    return {
      rooms: rooms.overview(),
      games: gameList().map(({ id, name, on }) => ({ id, name, on })),
      model: model.show(),
      address: address(),
      /** For how many seconds. Not the address itself: nobody should hand it on before it works. */
      waiting: wait && Math.round((now() - wait.since) / 1000),
      way: options.way?.show() ?? null,
      build,
    }
  }

  async function body(req: Request, max = MAX_BODY): Promise<unknown> {
    if (Number(req.headers.get('content-length') ?? max + 1) > max) return null
    try {
      return await req.json()
    } catch {
      return null
    }
  }

  async function api(req: Request, pathname: string, ip: string, front: boolean): Promise<Response> {
    const origin = ownOrigin(req)
    const https = origin?.protocol === 'https:'

    if (req.method !== 'POST') return json({ code: 'no' }, 405)
    if (!origin) return json({ code: 'wrong-origin' }, 403)
    const key = readCookie(req.headers.get('cookie'), https)

    if (pathname === '/api/hello') {
      const answer = { build, games: gameList().filter((g) => g.on), admin: key !== undefined && admins.is(hashKey(key)) }
      if (key) return json(answer)
      if (newDevices.full(ip, now())) return json({ code: 'slow-down' }, 429)
      newDevices.add(ip, now())
      return json(answer, 200, { 'set-cookie': writeCookie(newKey(), https) })
    }

    if (!key) return json({ code: 'no-device' }, 401)
    const device = hashKey(key)

    if (pathname === '/api/admin/claim') {
      if (wrongHere.full(ip, now()) || wrongAll.full('all', now())) return json({ code: 'slow-down' }, 429)
      const data = z.object({ key: z.string().max(100) }).safeParse(await body(req))
      if (data.success && admins.claim(device, data.data.key, now())) return json({ ok: true })
      wrongHere.add(ip, now())
      wrongAll.add('all', now())
      return json({ code: 'bad-link' }, 403)
    }

    if (pathname !== '/api/admin') return json({ code: 'no' }, 404)
    if (!admins.is(device)) return json({ code: 'not-admin' }, 403)
    const parsed = adminCommand.safeParse(await body(req))
    if (!parsed.success) return json({ code: 'bad-input' }, 400)
    const cmd = parsed.data
    if (cmd.do.startsWith('model-') && model.fixed) return json({ code: 'fixed' }, 409)
    // Anyone on the same Wi-Fi could read along.
    if ('key' in cmd && cmd.key && !https && !isThisComputer(origin)) return json({ code: 'not-safe' }, 403)
    switch (cmd.do) {
      case 'look':
        return json(overview())
      case 'open': {
        const room = rooms.open(cmd.lang as Lang)
        return room ? json({ room }) : json({ code: 'too-many-rooms' }, 409)
      }
      case 'close':
        return rooms.close(cmd.room) ? json(overview()) : json({ code: 'no-room' }, 404)
      case 'game': {
        if (!Object.hasOwn(games, cmd.game)) return json({ code: 'no-game' }, 404)
        store.setSetting('games-off', cmd.on ? off().filter((g) => g !== cmd.game) : [...new Set([...off(), cmd.game])])
        return json(overview())
      }
      case 'model':
        model.turn(cmd.on)
        return json(overview())
      case 'test-model': {
        const sample = readSample(await model.ask(sampleAsk(cmd.lang ?? 'bg')))
        return json({ ...overview(), sample })
      }
      case 'model-find':
        return json({ found: await model.find() })
      case 'model-list':
        return json(await model.list(cmd.url, cmd.key))
      case 'model-try':
        return json(await model.try(cmd, cmd.lang ?? 'bg'))
      case 'model-save':
        return model.save(cmd) ? json(overview()) : json({ code: 'bad-url' }, 400)
      case 'model-forget':
        model.forget()
        return json(overview())
      case 'pair':
        return json({ link: `/admin#${admins.newLink(now())}` })
      case 'way':
        if (!options.way) return json({ code: 'no' }, 404)
        // It closes the door everybody else came through, and can open one into the network at home.
        if (!front) return json({ code: 'only-here' }, 403)
        await options.way.set(cmd.way)
        return json(overview())
    }
  }

  function receive(ws: ServerWebSocket<Conn>, text: string): void {
    const { phone, bucket, ip } = ws.data
    if (!phone) return
    const time = now()
    if (!bucket.take(time)) return ws.close(4008, 'slow-down')
    if (text.length > MAX_MESSAGE && !text.startsWith('{"t":"move"')) return ws.close(4009, 'too-big')
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      return phone.send({ t: 'no', code: 'bad-input' })
    }
    const parsed = clientMessage.safeParse(raw)
    if (!parsed.success) return phone.send({ t: 'no', code: 'bad-input' })
    const m = parsed.data

    /** Codes can be guessed, so wrong ones are counted. */
    const withCode = (wrong: string, attempt: () => boolean) => {
      if (wrongHere.full(ip, time) || wrongAll.full('all', time)) return phone.send({ t: 'no', code: 'slow-down' })
      if (attempt()) return
      wrongHere.add(ip, time)
      wrongAll.add('all', time)
      phone.send({ t: 'no', code: wrong })
    }

    switch (m.t) {
      case 'ping':
        return phone.send({ t: 'pong' })
      case 'enter':
        // Whoever has a seat gets back in, however many wrong codes others are trying.
        if (rooms.hasSeat(phone.device, m.room)) return void rooms.enter(phone, m.room)
        return withCode('no-room', () => rooms.enter(phone, m.room))
      case 'claim':
        return withCode('bad-code', () => rooms.claim(phone, m.code))
      case 'join':
        return rooms.join(phone, m.name, m.avatar)
      case 'move':
        return rooms.move(phone, m)
      case 'host':
        return rooms.host(phone, m.command)
      case 'wish':
        return rooms.wish(phone, m.game)
      case 'handover':
        return rooms.handover(phone, m.seat)
      case 'invite':
        return rooms.invite(phone)
    }
  }

  const serve = (at: At, front = false) => Bun.serve<Conn>({
    port: at.port,
    hostname: at.hostname,
    maxRequestBodySize: 64 * 1024,

    async fetch(req, srv) {
      const { pathname } = new URL(req.url)
      const direct = srv.requestIP(req)?.address ?? '?'
      const ip = clientIp(req, direct, at.from ?? (front ? (options.proxy?.(direct) ?? null) : null))

      if (pathname === '/ws') {
        const origin = ownOrigin(req)
        if (!origin) return reply('wrong origin', 403)
        const key = readCookie(req.headers.get('cookie'), origin.protocol === 'https:')
        if (!key) return reply('no device', 401)
        const device = hashKey(key)
        const full = open >= MAX_CONNECTIONS || (connections.get(ip) ?? 0) >= MAX_PER_ADDRESS
        // Strangers can't keep out the people who are playing.
        if (full && !rooms.hasAnySeat(device)) return reply('full', 503)
        const data: Conn = { device, ip, phone: null, bucket: new Bucket(10, 30, now()) }
        return srv.upgrade(req, { data }) ? undefined : reply('not a websocket', 400)
      }
      if (pathname.startsWith('/api/')) return api(req, pathname, ip, front)
      if (pathname.startsWith('/mcp/')) {
        srv.timeout(req, 60) // `wait` takes its time
        return mcp(req, pathname.slice(5), ip)
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return reply(null, 405, { allow: 'GET, HEAD' })
      if (pathname === '/healthz') return reply('ok', 200, { 'cache-control': 'no-store' })

      const path = fileFor(webDir, pathname)
      if (path) {
        const file = Bun.file(path)
        if (await file.exists()) {
          const hashed = pathname.startsWith('/assets/')
          return reply(file, 200, {
            'content-type': file.type,
            'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
          })
        }
      }
      // A path with a file extension is a missing file. Anything else is a page of the app.
      return pathname.startsWith('/assets/') || /\.\w+$/.test(pathname) ? reply('not found', 404) : page()
    },

    websocket: {
      maxPayloadLength: MAX_MOVE,
      // Phones ping every 5 seconds. A locked one goes silent, and the others should see that soon.
      idleTimeout: 20,
      // A phone that doesn't read its messages holds nobody up: it's disconnected and comes back.
      backpressureLimit: 512 * 1024,
      closeOnBackpressureLimit: true,
      open(ws) {
        open++
        connections.set(ws.data.ip, (connections.get(ws.data.ip) ?? 0) + 1)
        const phone: Phone = {
          device: ws.data.device,
          room: null,
          send: (message: ServerMessage) => void ws.send(JSON.stringify(message)),
          bye: (why) => {
            ws.send(JSON.stringify({ t: 'bye', why } satisfies ServerMessage))
            ws.close(4000, why)
          },
        }
        ws.data.phone = phone
        ws.data.idle = setTimeout(() => phone.room === null && ws.close(4001, 'idle'), options.enterMs ?? ENTER_MS)
        rooms.connected(phone)
      },
      message(ws, message) {
        if (typeof message !== 'string') return ws.close(4003, 'text only')
        receive(ws, message)
      },
      close(ws) {
        open--
        const left = (connections.get(ws.data.ip) ?? 1) - 1
        if (left > 0) connections.set(ws.data.ip, left)
        else connections.delete(ws.data.ip)
        clearTimeout(ws.data.idle)
        if (ws.data.phone) rooms.disconnected(ws.data.phone)
      },
    },

    error(error) {
      log(`a request broke: ${error.name}`)
      return reply('something broke', 500)
    },
  })

  const server = serve({ port: options.port, hostname: options.hostname ?? '127.0.0.1' }, true)
  const doors = new Set<Door>()

  return {
    url: server.url,
    listen(at) {
      const s = serve(at)
      const door: Door = {
        url: s.url.origin,
        async close() {
          if (doors.delete(door)) await s.stop(true)
        },
      }
      doors.add(door)
      return door
    },
    rooms,
    admins,
    model,
    addressChanged: () => rooms.showAll(),
    async stop() {
      clearInterval(heartbeat)
      agents.stop()
      rooms.stop()
      await Promise.all([...doors].map((d) => d.close()))
      await server.stop(true)
    },
  }
}
