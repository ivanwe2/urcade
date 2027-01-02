import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The program as people start it, as a process of its own. Only the tunnel is a made-up one.

let dir: string
let programs: Program[]
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'urcade-desktop-'))
  programs = []
  const tunnel = join(dir, 'cloudflared')
  writeFileSync(tunnel, `#!/bin/sh\nexec '${process.execPath}' '${join(import.meta.dir, 'fake-tunnel.ts')}' works "$@"\n`)
  chmodSync(tunnel, 0o755)
})
afterEach(async () => {
  for (const p of programs) await p.end('SIGKILL')
  rmSync(dir, { recursive: true, force: true })
})

class Program {
  out = ''
  readonly child
  constructor(args: string[] = [], env: Record<string, string> = {}) {
    this.child = Bun.spawn([process.execPath, join(import.meta.dir, '../src/main.ts'), '--no-browser', ...args], {
      env: { ...process.env, DATA_DIR: join(dir, 'data'), CLOUDFLARED: join(dir, 'cloudflared'), ...env },
      stdout: 'pipe',
      stderr: 'inherit',
    })
    void this.read()
    programs.push(this)
  }
  private async read(): Promise<void> {
    const decoder = new TextDecoder()
    for await (const chunk of this.child.stdout) this.out += decoder.decode(chunk)
  }
  async says(what: RegExp): Promise<string> {
    for (const end = Date.now() + 8000; Date.now() < end; await Bun.sleep(20)) {
      const found = what.exec(this.out)
      if (found) return found[1] ?? found[0]
    }
    throw new Error(`waited for ${what}, got: ${this.out}`)
  }
  link = () => this.says(/(http:\S+\/admin#\S+)/)
  async end(signal: NodeJS.Signals): Promise<number | null> {
    if (this.child.exitCode === null) this.child.kill(signal)
    await this.child.exited
    return this.child.exitCode
  }
}

/** A browser on this computer that opens the link. */
async function browser(link: string) {
  const { origin, hash } = new URL(link)
  let cookie = ''
  const post = async (path: string, body: unknown = {}): Promise<any> => {
    const res = await fetch(origin + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', cookie }, body: JSON.stringify(body) })
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return res.json()
  }
  await post('/api/hello')
  expect(await post('/api/admin/claim', { key: hash.slice(1) })).toEqual({ ok: true })
  return { origin, admin: (command: unknown) => post('/api/admin', command) }
}

test('start it, open the link, and the server is yours. An address is on its way', async () => {
  const p = new Program()
  const { admin } = await browser(await p.link())
  await p.says(/public address is on its way/)
  const seen = await admin({ do: 'look' })
  expect(seen).toMatchObject({ address: null, way: { now: 'internet' } })
  expect(seen.waiting).toBeNumber()
})

test('started twice: the second one shows the page of the first and ends', async () => {
  const first = new Program()
  await browser(await first.link())
  const second = new Program()
  const { admin } = await browser(await second.link())
  expect(second.out).toContain('running already')
  expect(await second.child.exited).toBe(0)
  expect((await admin({ do: 'look' })).rooms).toEqual([])
  expect(first.child.exitCode).toBeNull()
})

test('killed, and started again: the same address, and the room is still there', async () => {
  const first = new Program()
  const a = await browser(await first.link())
  const { room } = await a.admin({ do: 'open', lang: 'en' })
  await first.end('SIGKILL')
  const second = new Program()
  await second.link()
  expect((await a.admin({ do: 'look' })).rooms).toMatchObject([{ code: room }])
})

test('another program has the port: Urcade takes the next one, unless you asked for this one', async () => {
  const other = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response('mine') })
  const port = String(other.port)
  try {
    const asked = new Program([], { PORT: port })
    expect(await asked.child.exited).toBe(1)
    const p = new Program()
    const { origin } = await browser(await p.link())
    expect(origin).not.toBe(`http://localhost:${port}`)
  } finally {
    await other.stop(true)
  }
})

test('closing it says goodbye: nothing is left running, and it can start again', async () => {
  for (const signal of ['SIGTERM', 'SIGHUP', 'SIGINT'] as const) {
    const p = new Program()
    const link = await p.link()
    expect(await p.end(signal)).toBe(0)
    expect(await fetch(link).then(() => 'open', () => 'closed')).toBe('closed')
  }
  expect(Bun.spawnSync(['pgrep', '-f', `${join(dir, 'data')}/cloudflared.yml`]).stdout.toString()).toBe('')
})

test('--version and --help start nothing, and a typo is told', async () => {
  const run = (...args: string[]) => new Program(args).child
  expect(await run('--version').exited).toBe(0)
  expect(await run('--help').exited).toBe(0)
  expect(await run('--nobrowser').exited).toBe(2)
})
