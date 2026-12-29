import { afterEach, expect, test } from 'bun:test'
import { join } from 'node:path'
import { Tunnel, type TunnelState } from '../src/tunnel.ts'

const fake = (how: string) => [process.execPath, join(import.meta.dir, 'fake-tunnel.ts'), how]
const tunnels: Tunnel[] = []
afterEach(() => Promise.all(tunnels.splice(0).map((t) => t.stop())))

function tunnel(how: string | null, extra: { env?: Record<string, string | undefined> } = {}): Tunnel {
  const t = new Tunnel({ program: how === null ? null : fake(how), config: '/tmp/empty.yml', pauses: [30, 60], checkMs: 20, stuckMs: 200, ...extra })
  tunnels.push(t)
  return t
}
async function until(t: Tunnel, state: TunnelState): Promise<void> {
  const end = Date.now() + 4000
  while (t.state !== state) {
    if (Date.now() > end) throw new Error(`it stayed ${t.state}`)
    await Bun.sleep(5)
  }
}
const told = async (t: Tunnel) => (await fetch(t.metrics!)).json() as Promise<{ pid: number; args: string[]; env: string[] }>
const alive = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

test('starts, says where to ask for the address, and stops for good', async () => {
  const t = tunnel('works')
  expect([t.state, t.metrics]).toEqual(['off', null])
  t.start(4321)
  t.start(4321)
  expect(t.state).toBe('starting')
  await until(t, 'on')
  expect(await (await fetch(`${t.metrics}/quicktunnel`)).json()).toEqual({ hostname: 'for-4321.trycloudflare.com' })
  const { pid } = await told(t)
  await t.stop()
  expect([t.state, t.metrics]).toEqual(['off', null])
  expect(alive(pid)).toBe(false)
  t.start(4322)
  await until(t, 'on')
  expect(await (await fetch(`${t.metrics}/quicktunnel`)).json()).toEqual({ hostname: 'for-4322.trycloudflare.com' })
})

test("somebody's own Cloudflare settings don't get in the way", async () => {
  const t = tunnel('works', { env: { ...process.env, TUNNEL_TOKEN: 'theirs', TUNNEL_URL: 'http://other' } })
  t.start(4321)
  await until(t, 'on')
  const { args, env } = await told(t)
  expect(args.slice(0, 3)).toEqual(['tunnel', '--config', '/tmp/empty.yml'])
  expect(args).toContain('http://127.0.0.1:4321')
  expect(env.filter((name) => name.startsWith('TUNNEL_'))).toEqual([])
  expect(env).toContain('PATH')
})

test('it ends by itself: a new one', async () => {
  const t = tunnel('works')
  t.start(4321)
  await until(t, 'on')
  const { pid } = await told(t)
  process.kill(pid, 'SIGKILL')
  await until(t, 'trouble')
  expect(t.metrics).toBeNull()
  await until(t, 'on')
  expect((await told(t)).pid).not.toBe(pid)
})

test("no internet: trouble, and it's tried again until somebody stops it", async () => {
  const t = tunnel('refuses')
  t.start(4321)
  await until(t, 'trouble')
  await Bun.sleep(150)
  expect(t.state).toBe('trouble')
  await t.stop()
  expect(t.state).toBe('off')
})

test("a network that lets nothing through: trouble, though the program runs", async () => {
  const t = tunnel('stuck')
  t.start(4321)
  await until(t, 'trouble')
  expect(t.metrics).not.toBeNull()
})

test('without the program next to Urcade there is no tunnel', () => {
  const t = tunnel(null)
  t.start(4321)
  expect(t.state).toBe('missing')
})

test('Urcade is killed: the tunnel ends too', async () => {
  const owner = Bun.spawn(
    [
      process.execPath,
      '-e',
      `import { Tunnel } from ${JSON.stringify(join(import.meta.dir, '../src/tunnel.ts'))}
       const t = new Tunnel({ program: ${JSON.stringify(fake('works'))}, config: '/tmp/empty.yml', checkMs: 20 })
       t.start(4321)
       while (t.state !== 'on') await Bun.sleep(10)
       console.log((await (await fetch(t.metrics)).json()).pid)`,
    ],
    { stdout: 'pipe', stderr: 'inherit' },
  )
  const { value } = await owner.stdout.getReader().read()
  const pid = Number(new TextDecoder().decode(value))
  expect(alive(pid)).toBe(true)
  owner.kill('SIGKILL')
  await owner.exited
  for (let i = 0; i < 100 && alive(pid); i++) await Bun.sleep(20)
  expect(alive(pid)).toBe(false)
})
