import { lookup } from 'node:dns/promises'
import { readFile } from 'node:fs/promises'
import { answers, known, type Known } from './known.ts'

/**
 * Who a connection comes from. Cloudflare writes the real address into a header of its own.
 * Other proxies add it to a list. A header that the proxy doesn't write itself can be made up
 * by anyone, so each kind is believed only for its own.
 */
export type Proxy = 'cloudflare' | 'proxy' | null

export type AddressOptions = {
  /** Set by hand. Wins over everything else. */
  url?: string | undefined
  /** Where our Cloudflare tunnel says which address it got. */
  tunnelMetrics?: string | (() => string | null) | undefined
  /** A file with the address, written by our Tailscale container. */
  file?: string | undefined
  /** Our own proxies by name, such as "funnel". */
  proxyHosts?: string | undefined
  /** Other proxies by IP address. "gateway" is this computer, seen from inside a container. */
  proxies?: string | undefined
  /** The internet and the time, for tests. */
  known?: (name: string) => Promise<Known>
  answers?: (url: string) => Promise<Known>
  now?: () => number
}

/** An address we have that phones can't use yet. */
export type Waiting = { url: string; since: number }

/**
 * An address the internet knows but that we can't reach ourselves is shown after this long. Then the
 * trouble is likely only ours: a VPN, or a router that doesn't let this computer visit itself.
 */
const BELIEVE_MS = 60_000

const list = (text: string | undefined) => (text ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const withoutPrefix = (ip: string) => ip.replace(/^::ffff:/, '')

/** Finds out the public address, and which connections come through our own tunnels. */
export class Address {
  private value: string | null
  private wait: (Waiting & { foundAt: number | null }) | null = null
  /** It worked once, so it isn't checked again. */
  private proven: string | null = null
  private byHand: string | null = null
  private cloudflare = new Set<string>()
  private proxies = new Set<string>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private stopped = false
  /** Counts the looks. Asking the internet takes seconds, and by then the answer can be about the past. */
  private latest = 0
  private readonly o: AddressOptions
  private readonly fixed: string | null

  constructor(o: AddressOptions) {
    this.o = o
    this.fixed = o.url ? new URL(o.url).origin : null
    this.value = this.fixed
  }

  /** An address that works. */
  get(): string | null {
    return this.value
  }

  /** The one we're waiting for, when none works yet. */
  waiting(): Waiting | null {
    return this.wait && { url: this.wait.url, since: this.wait.since }
  }

  /** This one from now on, whatever the tunnels say. null goes back to them. */
  use(url: string | null): void {
    this.byHand = url
  }

  proxy(ip: string): Proxy {
    const plain = withoutPrefix(ip)
    return this.cloudflare.has(plain) ? 'cloudflare' : this.proxies.has(plain) ? 'proxy' : null
  }

  /** Looks now and then. A tunnel may start later than the hub, or not at all. */
  watch(changed: () => void, everyMs = 5000): void {
    const state = () => `${this.value} ${this.wait?.url}`
    const look = async () => {
      const before = state()
      await this.look()
      if (this.stopped) return
      if (state() !== before) changed()
      this.timer = setTimeout(() => void look(), everyMs)
    }
    void look()
  }

  async look(): Promise<void> {
    const mine = ++this.latest
    const [quick, file, hosts, gateway] = await Promise.all([
      this.quickTunnel(),
      this.fromFile(),
      Promise.all(list(this.o.proxyHosts).map(addressesOf)),
      list(this.o.proxies).includes('gateway') ? gatewayAddress() : null,
    ])
    this.proxies = new Set([...hosts.flat(), ...list(this.o.proxies).filter((p) => p !== 'gateway'), ...(gateway ? [gateway] : [])])
    if (mine !== this.latest) return
    const chosen = this.byHand ?? this.fixed
    // The one that stays is better than the one that changes.
    const url = chosen ?? file ?? quick
    const good = url === null || url === chosen || url === this.proven || (await this.works(url))
    if (!good || mine !== this.latest) return
    this.value = url
    this.wait = null
  }

  /** Whether phones can use it. Until then there's no address, only one we're waiting for. */
  private async works(url: string): Promise<boolean> {
    const now = this.o.now ?? Date.now
    if (this.wait?.url !== url) this.wait = { url, since: now(), foundAt: null }
    const { wait } = this
    this.value = null
    if ((await (this.o.known ?? known)(new URL(url).hostname)) === 'no') {
      wait.foundAt = null
      return false
    }
    wait.foundAt ??= now()
    const answer = await (this.o.answers ?? answers)(url)
    if (answer === 'no' || (answer === 'unsure' && now() - wait.foundAt < BELIEVE_MS)) return false
    this.proven = url
    return true
  }

  private async quickTunnel(): Promise<string | null> {
    const tunnelMetrics = typeof this.o.tunnelMetrics === 'function' ? this.o.tunnelMetrics() : this.o.tunnelMetrics
    if (!tunnelMetrics) return null
    try {
      this.cloudflare = new Set(await addressesOf(new URL(tunnelMetrics).hostname))
      if (this.cloudflare.size === 0) return null
      const res = await fetch(new URL('/quicktunnel', tunnelMetrics), { signal: AbortSignal.timeout(2000) })
      const { hostname } = (await res.json()) as { hostname?: unknown }
      return isHostname(hostname) ? `https://${hostname}` : null
    } catch {
      return null
    }
  }

  private async fromFile(): Promise<string | null> {
    if (!this.o.file) return null
    try {
      const text = (await readFile(this.o.file, 'utf8')).trim()
      return text.startsWith('https://') && isHostname(text.slice(8)) ? text : null
    } catch {
      return null
    }
  }

  stop(): void {
    this.stopped = true
    clearTimeout(this.timer)
  }
}

function isHostname(name: unknown): name is string {
  return typeof name === 'string' && name.length < 254 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)
}

async function addressesOf(host: string): Promise<string[]> {
  try {
    return (await lookup(host, { all: true })).map((a) => withoutPrefix(a.address))
  } catch {
    return [] // not running
  }
}

/** Where this container's way out leads: the computer it runs on. */
export async function gatewayAddress(table?: string): Promise<string | null> {
  try {
    const lines = (table ?? (await readFile('/proc/net/route', 'utf8'))).split('\n').slice(1)
    const route = lines.map((l) => l.trim().split(/\s+/)).find((f) => f[1] === '00000000' && f[2] && f[2] !== '00000000')
    if (!route) return null
    // Four bytes in hex, the last one first.
    return [6, 4, 2, 0].map((i) => Number.parseInt(route[2]!.slice(i, i + 2), 16)).join('.')
  } catch {
    return null
  }
}
