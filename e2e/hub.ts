import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** A real hub in a process of its own, so a test can kill it. */
export class HubProcess {
  readonly url: string
  adminLink = ''
  private readonly port: number
  private readonly dir = mkdtempSync(join(tmpdir(), 'urcade-e2e-'))
  private child: ChildProcess | null = null

  constructor(port: number) {
    this.port = port
    this.url = `http://localhost:${port}`
  }

  async start(): Promise<void> {
    const child = spawn('bun', ['apps/hub/src/main.ts'], {
      env: { ...process.env, PORT: String(this.port), DATA_DIR: this.dir, URCADE_DEV: '1', MODEL_URL: '', TUNNEL_METRICS: '', URCADE_URL: 'https://party.example.com' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    this.child = child
    let out = ''
    child.stdout!.on('data', (d) => (out += d))
    for (let i = 0; i < 100; i++) {
      const link = /http:\S+\/admin#\S+/.exec(out)?.[0]
      if (link) this.adminLink = link
      // It can answer before its first lines have reached us. Only the first start has a link.
      if (this.adminLink && (await fetch(`${this.url}/healthz`).then((r) => r.ok, () => false))) return
      await new Promise((r) => setTimeout(r, 100))
    }
    throw new Error(`the hub didn't start: ${out}`)
  }

  /** Without a goodbye, like a power cut. */
  async kill(): Promise<void> {
    const child = this.child
    if (!child || child.exitCode !== null) return
    const gone = new Promise((r) => child.once('exit', r))
    child.kill('SIGKILL')
    await gone
  }

  async end(): Promise<void> {
    await this.kill()
    rmSync(this.dir, { recursive: true, force: true })
  }
}
