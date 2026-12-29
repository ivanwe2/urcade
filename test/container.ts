// Run by CI against the real container: does "localhost" on the admin page reach a model on this computer?
// docker compose up --detach --wait && bun test/container.ts
const hub = 'http://localhost:8080'
const model = Bun.serve({
  port: 11434,
  hostname: '0.0.0.0',
  fetch: (req) =>
    new URL(req.url).pathname === '/v1/models'
      ? Response.json({ data: [{ id: 'small' }] })
      : Response.json({ choices: [{ message: { content: '{"question":"Is anybody there?"}' }, finish_reason: 'stop' }] }),
})

let cookie = ''
async function post(path: string, body: unknown): Promise<any> {
  const res = await fetch(hub + path, { method: 'POST', headers: { origin: hub, 'content-type': 'application/json', cookie }, body: JSON.stringify(body) })
  cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
  return res.json()
}

const link = Bun.spawnSync(['docker', 'compose', 'exec', '-T', 'hub', 'bun', 'run', 'admin-link']).stdout.toString()
await post('/api/hello', {})
await post('/api/admin/claim', { key: /#(\S+)/.exec(link)?.[1] })
const { found } = await post('/api/admin', { do: 'model-find' })
const tried = await post('/api/admin', { do: 'model-try', url: 'localhost:11434', name: 'small', think: false })
model.stop(true)

const ok = found?.some((f: { url: string }) => f.url === 'http://localhost:11434/v1') && tried.sample === 'Is anybody there?'
console.log(ok ? 'The container reaches a model on this computer.' : `It does not: ${JSON.stringify({ found, tried })}\nA firewall can be the reason: see docs/hosting.md`)
process.exit(ok ? 0 : 1)

export {}
