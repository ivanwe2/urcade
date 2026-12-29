import { lookup } from 'node:dns/promises'
import { readFile } from 'node:fs/promises'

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
  tunnelMetrics?: string | undefined
  /** A file with the address, written by our Tailscale container. */
  file?: string | undefined
  /** Our own proxies by name, such as "funnel". */
  proxyHosts?: string | undefined
  /** Other proxies by IP address. "gateway" is this computer, seen from inside a container. */
  proxies?: string | undefined
}

const list = (text: string | undefined) => (text ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const withoutPrefix = (ip: string) => ip.replace(/^::ffff:/, '')

/** Finds out the public address, and which connections come through our own tunnels. */
export class Address {
  private value: string | null
  private cloudflare = new Set<string>()
  private proxies = new Set<string>()
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly o: AddressOptions
  private readonly fixed: string | null

  constructor(o: AddressOptions) {
    this.o = o
    this.fixed = o.url ? new URL(o.url).origin : null
    this.value = this.fixed
  }

  get(): string | null {
    return this.value
  }

  proxy(ip: string): Proxy {
    const plain = withoutPrefix(ip)
    return this.cloudflare.has(plain) ? 'cloudflare' : this.proxies.has(plain) ? 'proxy' : null
  }

  /** Looks now and then. A tunnel may start later than the hub, or not at all. */
  watch(changed: () => void, everyMs = 5000): void {
    const look = async () => {
      const before = this.value
      await this.look()
      if (this.value !== before) changed()
    }
    void look()
    this.timer = setInterval(() => void look(), everyMs)
  }

  async look(): Promise<void> {
    const [quick, file, hosts, gateway] = await Promise.all([
      this.quickTunnel(),
      this.fromFile(),
      Promise.all(list(this.o.proxyHosts).map(addressesOf)),
      list(this.o.proxies).includes('gateway') ? gatewayAddress() : null,
    ])
    this.proxies = new Set([...hosts.flat(), ...list(this.o.proxies).filter((p) => p !== 'gateway'), ...(gateway ? [gateway] : [])])
    // The one that stays is better than the one that changes.
    this.value = this.fixed ?? file ?? quick
  }

  private async quickTunnel(): Promise<string | null> {
    const { tunnelMetrics } = this.o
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
    clearInterval(this.timer)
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
