import type { Door, Hub, Way, WayView } from '../../hub/src/server.ts'
import type { Tunnel } from './tunnel.ts'

type Options = {
  /** The front door's. The Wi-Fi gets the same one when it can, so the address looks familiar. */
  port: number
  tunnel: Pick<Tunnel, 'state' | 'start' | 'stop'>
  listen: Hub['listen']
  /** This address goes into the QR code. null: whatever the tunnel gets. */
  show: (url: string | null) => Promise<void>
  /** This computer's address on the network at home. */
  findHome: () => Promise<string | null>
  saved: () => Way | null
  save: (way: Way) => void
}

/** How phones get here: through the tunnel, or straight over the Wi-Fi at home. Only one door is open at a time. */
export class Ways {
  private readonly o: Options
  private now: Way
  private door: Door | null = null
  private home: string | null = null
  /** What the open door on the Wi-Fi was opened for. */
  private openFor: string | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private queue: Promise<void> = Promise.resolve()

  constructor(o: Options) {
    this.o = o
    this.now = o.saved() ?? 'internet'
  }

  show(): WayView {
    return { now: this.now, internet: this.o.tunnel.state, wifi: this.home !== null }
  }

  async start(everyMs = 10_000): Promise<void> {
    await this.inTurn(() => this.open())
    this.timer = setInterval(() => void this.look(), everyMs)
  }

  set(way: Way): Promise<void> {
    return this.inTurn(async () => {
      if (way === this.now) return
      this.now = way
      this.o.save(way)
      await this.close()
      await this.open()
    })
  }

  /** Computers change networks and addresses. */
  look(): Promise<void> {
    return this.inTurn(async () => {
      this.home = await this.o.findHome()
      if (this.now !== 'wifi' || this.home === this.openFor) return
      await this.close()
      await this.open()
    })
  }

  stop(): Promise<void> {
    clearInterval(this.timer)
    return this.inTurn(() => this.close())
  }

  private async open(): Promise<void> {
    this.home = await this.o.findHome()
    if (this.now === 'internet') {
      this.door = this.o.listen({ hostname: '127.0.0.1', port: 0, from: 'cloudflare' })
      this.o.tunnel.start(Number(new URL(this.door.url).port))
      return this.o.show(null)
    }
    if (this.home !== null) this.door = this.onWifi(this.home)
    this.openFor = this.home
    await this.o.show(this.door?.url ?? null)
  }

  private onWifi(hostname: string): Door | null {
    for (const port of [this.o.port, 0]) {
      try {
        return this.o.listen({ hostname, port })
      } catch {
        // somebody else has it
      }
    }
    return null
  }

  private async close(): Promise<void> {
    await this.o.tunnel.stop()
    await this.door?.close()
    this.door = null
    this.openFor = null
  }

  private inTurn(what: () => Promise<void>): Promise<void> {
    const mine = this.queue.then(what)
    this.queue = mine.catch(() => {})
    return mine
  }
}
