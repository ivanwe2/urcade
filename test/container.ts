// Tries a finished image the way a stranger runs it: from a folder with nothing but a compose file in it.
//   bun test/container.ts <the version before> <the image to try>
// A room is in the middle of a game while the server is updated. Then: does "localhost" on the admin page
// reach a model on this computer? Run by CI on both kinds of processor, and before every release.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { games } from '../games/index.ts'
import { Bot, startBots } from '../packages/cli/src/bots.ts'
import { inOneFile } from '../tools/release-compose.ts'

const [before, image] = process.argv.slice(2)
if (!before || !image) {
  console.error('bun test/container.ts <the version before> <the image to try>')
  process.exit(2)
}
const port = process.env.PORT ?? '8080'
const hub = `http://localhost:${port}`
const dir = mkdtempSync(join(tmpdir(), 'urcade-container-'))
const source = readFileSync(join(import.meta.dir, '../compose.yaml'), 'utf8')

function compose(...args: string[]): string {
  const p = Bun.spawnSync(['docker', 'compose', '--project-name', 'urcade-container-test', ...args], { cwd: dir, env: { ...process.env, PORT: port } })
  if (!p.success) throw new Error(`docker compose ${args.join(' ')} failed:\n${p.stderr}`)
  return p.stdout.toString()
}
function run(which: string): void {
  writeFileSync(join(dir, 'compose.yaml'), inOneFile(source, which))
  compose('up', '--detach', '--wait')
}

let cookie = ''
async function post(path: string, body: unknown): Promise<any> {
  const res = await fetch(hub + path, { method: 'POST', headers: { origin: hub, 'content-type': 'application/json', cookie }, body: JSON.stringify(body) })
  cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
  return res.json()
}
async function until(what: string, seconds: number, ok: () => unknown): Promise<void> {
  const end = Date.now() + seconds * 1000
  while (!ok()) {
    if (Date.now() > end) throw new Error(`waited ${seconds} seconds in vain: ${what}`)
    await Bun.sleep(50)
  }
}

async function update(): Promise<string> {
  const { room } = await post('/api/admin', { do: 'open', lang: 'en' })
  const pause = [200, 900] as const
  // The host's seat belongs to the admin's phone, and it plays along like everyone else.
  const host = new Bot({ url: hub, room, name: 'Host', avatar: 'owl', seed: 1, games, pause }) as any
  host.cookie = cookie
  await host.start()
  await until('the host has a seat', 10, () => host.view?.you)
  const bots: Bot[] = [host, ...(await startBots({ url: hub, room, count: 4, drop: 0, seed: 2 }, games, pause))]
  try {
    await until('everyone is in', 15, () => host.view.people.length === 5)
    host.send({ t: 'host', command: { do: 'choose', game: 'truths', options: {} } })
    host.send({ t: 'host', command: { do: 'start' } })
    await until('the third phase', 90, () => host.view.play?.phaseNo >= 3)
    const was = host.view
    const gone: string[] = []
    for (const b of bots) void b.done.then((why) => gone.push(why))

    const t = Date.now()
    host.view = null
    run(image!)
    await until('the host is back', 20, () => host.view)
    const away = ((Date.now() - t) / 1000).toFixed(1)
    if (host.view.play?.game !== 'truths' || host.view.play.phaseNo < was.play.phaseNo) throw new Error(`the game was lost: ${host.view.status}`)
    await until('the end of the game', 300, () => host.view.status === 'results')
    if (gone.length) throw new Error(`somebody was sent away: ${gone}`)
    const seats = (view: any) => view.people.map((p: any) => `${p.id} ${p.name}`).sort().join()
    if (seats(host.view) !== seats(was)) throw new Error('not everyone kept their seat')
    if (!(host.view.results.board.length === 5)) throw new Error('somebody is missing from the scores')
    return `Updated in the middle of a game in ${away} s. All 5 players finished it.`
  } finally {
    for (const b of bots) b.stop()
    await post('/api/admin', { do: 'close', room })
  }
}

async function localModel(): Promise<string> {
  const model = Bun.serve({
    port: 11434,
    hostname: '0.0.0.0',
    fetch: (req) =>
      new URL(req.url).pathname === '/v1/models'
        ? Response.json({ data: [{ id: 'small' }] })
        : Response.json({ choices: [{ message: { content: '{"question":"Is anybody there?"}' }, finish_reason: 'stop' }] }),
  })
  try {
    const { found } = await post('/api/admin', { do: 'model-find' })
    const tried = await post('/api/admin', { do: 'model-try', url: 'localhost:11434', name: 'small', think: false })
    if (found?.some((f: { url: string }) => f.url === 'http://localhost:11434/v1') && tried.sample === 'Is anybody there?')
      return 'The container reaches a model on this computer.'
    throw new Error(`the container can't reach a model on this computer: ${JSON.stringify({ found, tried })}\nA firewall can be the reason: see docs/hosting.md`)
  } finally {
    model.stop(true)
  }
}

let failed = false
try {
  run(before)
  await post('/api/hello', {})
  await post('/api/admin/claim', { key: /#(\S+)/.exec(compose('exec', '-T', 'hub', 'bun', 'run', 'admin-link'))?.[1] })
  for (const check of [update, localModel]) {
    try {
      console.log(`ok    ${await check()}`)
    } catch (e) {
      failed = true
      console.log(`WRONG ${(e as Error).message}`)
    }
  }
  if (failed) console.log(compose('logs', 'hub').replace(/admin#\S+/g, 'admin#…'))
} finally {
  compose('down', '--volumes')
  rmSync(dir, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
