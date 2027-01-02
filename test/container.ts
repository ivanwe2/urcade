// Tries a finished image the way a stranger runs it: from a folder with nothing but a compose file in it.
//   bun test/container.ts <the version before> <the image to try>
// A room is in the middle of a game while the server is updated. Then: does "localhost" on the admin page
// reach a model on this computer? Run by CI on both kinds of processor, and before every release.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inOneFile } from '../tools/release-compose.ts'
import { AdminPage, interrupted, trial } from './evening.ts'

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

const admin = new AdminPage(hub)

async function update(): Promise<string> {
  const away = await interrupted(admin, () => run(image!))
  return `Updated in the middle of a game in ${away} s. All 5 players finished it.`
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
    const { found } = await admin.post('/api/admin', { do: 'model-find' })
    const tried = await admin.post('/api/admin', { do: 'model-try', url: 'localhost:11434', name: 'small', think: false })
    if (found?.some((f: { url: string }) => f.url === 'http://localhost:11434/v1') && tried.sample === 'Is anybody there?')
      return 'The container reaches a model on this computer.'
    throw new Error(`the container can't reach a model on this computer: ${JSON.stringify({ found, tried })}\nA firewall can be the reason: see docs/hosting.md`)
  } finally {
    model.stop(true)
  }
}

let well = false
try {
  run(before)
  await admin.claim(/#(\S+)/.exec(compose('exec', '-T', 'hub', 'bun', 'run', 'admin-link'))?.[1])
  well = await trial([update, localModel])
  if (!well) console.log(compose('logs', 'hub').replace(/admin#\S+/g, 'admin#…'))
} finally {
  compose('down', '--volumes')
  rmSync(dir, { recursive: true, force: true })
}
process.exit(well ? 0 : 1)
