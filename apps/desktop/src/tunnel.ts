import { createServer } from 'node:net'

/** missing: Cloudflare's program isn't there. trouble: it doesn't get through, and we go on trying. */
export type TunnelState = 'off' | 'starting' | 'on' | 'missing' | 'trouble'

type Options = {
  /** Cloudflare's program, or null when it's missing. */
  program: string[] | null
  /** An empty file. Without it the program reads the settings somebody has for tunnels of their own. */
  config: string
  env?: Record<string, string | undefined>
  /** Between two tries, in ms. The last one repeats. Asking too often makes Cloudflare refuse. */
  pauses?: number[]
  checkMs?: number
  /** Running for this long without getting through is trouble. */
  stuckMs?: number
}

/**
 * Ends the program when this script's input ends. The system closes that when Urcade is gone, however it
 * went. Otherwise a tunnel could stay open after a crash, to whatever uses the port next.
 */
const KEEPER = `
exec 3<&0
"$@" </dev/null & p=$!
{ read -r _ <&3; kill "$p"; } 2>/dev/null & r=$!
wait "$p"; code=$?
kill "$r" 2>/dev/null
exit "$code"`

/** Windows ends a program we started together with us. */
const kept = (command: string[]) => (process.platform === 'win32' ? command : ['/bin/sh', '-c', KEEPER, 'sh', ...command])

const PAUSES = [5000, 15_000, 30_000, 60_000, 120_000]

/** Cloudflare's quick tunnel: a public address without an account. Which one it got, it says at `metrics`. */
export class Tunnel {
  state: TunnelState = 'off'
  /** Where the program answers questions about itself, while it runs. */
  metrics: string | null = null
  private readonly o: Options
  private run: { over: boolean; end(): void; done: Promise<void> } | null = null

  constructor(o: Options) {
    this.o = o
  }

  /** Visitors arrive at this port of our own computer. */
  start(port: number): void {
    if (this.run) return
    const { program } = this.o
    if (!program) {
      this.state = 'missing'
      return
    }
    this.state = 'starting'
    const run = { over: false, end() {}, done: Promise.resolve() }
    this.run = run
    run.done = this.keep(program, port, run)
  }

  async stop(): Promise<void> {
    const { run } = this
    this.run = null
    this.state = 'off'
    this.metrics = null
    if (!run) return
    run.over = true
    run.end()
    // Its input is closed, so it ends even if we don't wait for it.
    await Promise.race([run.done, Bun.sleep(3000)])
  }

  private async keep(program: string[], port: number, run: { over: boolean; end(): void }): Promise<void> {
    const pauses = this.o.pauses ?? PAUSES
    for (let failed = 0; !run.over; failed++) {
      const startedAt = Date.now()
      const metricsPort = await freePort()
      if (run.over) return
      let child
      try {
        child = Bun.spawn(kept([...program, ...this.args(port, metricsPort)]), { env: this.env(), stdin: 'pipe', stdout: 'ignore', stderr: 'ignore', windowsHide: true })
      } catch {
        this.state = 'trouble' // not allowed to run, for example
      }
      if (child) {
        const { stdin } = child
        const mine = child
        run.end = () => {
          stdin.end()
          if (process.platform === 'win32') mine.kill()
        }
        this.metrics = `http://127.0.0.1:${metricsPort}`
        const checks = setInterval(() => void this.check(run, startedAt), this.o.checkMs ?? 2000)
        await child.exited
        clearInterval(checks)
        stdin.end()
      }
      if (run.over) return
      this.metrics = null
      this.state = 'trouble'
      // It worked for a while, so this is a new problem.
      if (Date.now() - startedAt > 10 * 60_000) failed = 0
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, pauses[Math.min(failed, pauses.length - 1)])
        run.end = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
  }

  private args(port: number, metricsPort: number): string[] {
    return [
      'tunnel',
      ...['--config', this.o.config],
      '--no-autoupdate',
      ...['--metrics', `127.0.0.1:${metricsPort}`],
      ...['--grace-period', '1s'],
      '--management-diagnostics=false',
      ...['--url', `http://127.0.0.1:${port}`],
    ]
  }

  /** Every option of the program can also come from a variable. */
  private env(): Record<string, string | undefined> {
    return Object.fromEntries(Object.entries(this.o.env ?? process.env).filter(([name]) => !name.toUpperCase().startsWith('TUNNEL_')))
  }

  private async check(run: { over: boolean }, startedAt: number): Promise<void> {
    const { metrics } = this
    if (!metrics) return
    let through = false
    try {
      const res = await fetch(`${metrics}/ready`, { signal: AbortSignal.timeout(1500) })
      through = (((await res.json()) as { readyConnections?: number }).readyConnections ?? 0) > 0
    } catch {
      // not up yet
    }
    if (run.over || this.metrics !== metrics) return
    if (through) this.state = 'on'
    else if (Date.now() - startedAt > (this.o.stuckMs ?? 30_000)) this.state = 'trouble'
  }
}

/** One that nobody uses right now. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number }
      s.close(() => resolve(port))
    })
  })
}
