// Stands in for Cloudflare's program: bun fake-tunnel.ts <how it behaves> <what cloudflared gets>
const [how, ...args] = process.argv.slice(2)
const after = (name: string) => args[args.indexOf(name) + 1]!
if (how === 'refuses') process.exit(1)
const [hostname, port] = after('--metrics').split(':')
Bun.serve({
  hostname: hostname!,
  port: Number(port),
  fetch(req) {
    const { pathname } = new URL(req.url)
    if (pathname === '/ready') return Response.json({ readyConnections: how === 'stuck' ? 0 : 1 })
    if (pathname === '/quicktunnel') return Response.json({ hostname: `for-${new URL(after('--url')).port}.trycloudflare.com` })
    return Response.json({ pid: process.pid, args, env: Object.keys(process.env) })
  },
})
