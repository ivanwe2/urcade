import { lookup } from 'node:dns/promises'

/**
 * Finds out the public address. It's either set by hand, or it comes from the Cloudflare
 * tunnel next to this program, which gets a new one every time it starts.
 */
export class Address {
  private value: string | null
  private tunnelIps = new Set<string>()
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly metrics: string | undefined
  private readonly fixed: boolean
  private readonly proxies: ReadonlySet<string>

  constructor(o: { url?: string | undefined; tunnelMetrics?: string | undefined; proxies?: string | undefined }) {
    this.fixed = Boolean(o.url)
    this.value = o.url ? new URL(o.url).origin : null
    this.metrics = o.tunnelMetrics
    this.proxies = new Set((o.proxies ?? '').split(',').map((s) => s.trim()).filter(Boolean))
  }

  get(): string | null {
    return this.value
  }

  /** Only our own tunnel, or a proxy named by hand, may say who a request really comes from. */
  trusted(ip: string): boolean {
    const plain = ip.replace(/^::ffff:/, '')
    return this.tunnelIps.has(plain) || this.proxies.has(plain)
  }

  /** Looks now and then. The tunnel may start later than the hub, or not at all. */
  watch(changed: () => void, everyMs = 5000): void {
    if (!this.metrics) return
    const look = async () => {
      const before = this.value
      await this.look()
      if (this.value !== before) changed()
    }
    void look()
    this.timer = setInterval(() => void look(), everyMs)
  }

  async look(): Promise<void> {
    try {
      const { hostname } = new URL(this.metrics!)
      this.tunnelIps = new Set((await lookup(hostname, { all: true })).map((a) => a.address))
      const res = await fetch(new URL('/quicktunnel', this.metrics), { signal: AbortSignal.timeout(2000) })
      const data = (await res.json()) as { hostname?: unknown }
      const name = typeof data.hostname === 'string' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(data.hostname) ? data.hostname : null
      if (!this.fixed) this.value = name && `https://${name}`
    } catch {
      this.tunnelIps = new Set()
      if (!this.fixed) this.value = null
    }
  }

  stop(): void {
    clearInterval(this.timer)
  }
}
