import { resolve, sep } from 'node:path'

export type HubOptions = {
  port: number
  hostname?: string
  /** The built web app. */
  webDir: string
}

export type Hub = {
  url: URL
  /** Closes the open connections, then the server. */
  stop(): Promise<void>
}

const securityHeaders = {
  'content-security-policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}

function reply(body: BodyInit | null, status: number, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...securityHeaders, ...headers } })
}

/** The file a URL path points to, or null when it would leave the folder. */
function fileFor(webDir: string, pathname: string): string | null {
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (path.includes('\0') || path.includes('\\')) return null
  const file = resolve(webDir, `.${path}`)
  return file.startsWith(webDir + sep) ? file : null
}

export function startHub(options: HubOptions): Hub {
  const webDir = resolve(options.webDir)

  async function page(): Promise<Response> {
    const index = Bun.file(resolve(webDir, 'index.html'))
    if (!(await index.exists())) return reply('The web app is not built yet: bun run build', 503)
    return reply(index, 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
  }

  const server = Bun.serve({
    port: options.port,
    hostname: options.hostname ?? '127.0.0.1',
    async fetch(req) {
      const { pathname } = new URL(req.url)
      if (req.method !== 'GET' && req.method !== 'HEAD') return reply(null, 405, { allow: 'GET, HEAD' })
      if (pathname === '/healthz') return reply('ok', 200, { 'cache-control': 'no-store' })

      const path = fileFor(webDir, pathname)
      if (path) {
        const file = Bun.file(path)
        if (await file.exists()) {
          const hashed = pathname.startsWith('/assets/')
          return reply(file, 200, {
            'content-type': file.type,
            'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
          })
        }
      }
      // A path with a file extension is a missing file. Anything else is a page of the app.
      return pathname.startsWith('/assets/') || /\.\w+$/.test(pathname) ? reply('not found', 404) : page()
    },
    error() {
      return reply('something broke', 500)
    },
  })

  return {
    url: server.url,
    stop: () => server.stop(true),
  }
}
