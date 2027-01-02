import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { games } from '../../../games/index.ts'
import { Address } from './address.ts'
import { connect } from './model-setup.ts'
import type { ModelConfig } from './model.ts'
import { startHub } from './server.ts'
import { Store } from './store.ts'

const env = process.env
const dataDir = env.DATA_DIR ?? join(import.meta.dir, '../../../data')
mkdirSync(dataDir, { recursive: true })
const store = new Store(join(dataDir, 'urcade.sqlite'))
const port = Number(env.PORT ?? 8080)

const model: ModelConfig | null =
  env.MODEL_URL && env.MODEL_NAME
    ? {
        baseUrl: env.MODEL_URL,
        model: env.MODEL_NAME,
        ...(env.MODEL_KEY ? { key: env.MODEL_KEY } : {}),
        ...(env.MODEL_EXTRA ? { extra: JSON.parse(env.MODEL_EXTRA) as Record<string, unknown> } : {}),
      }
    : null

const address = new Address({
  url: env.URCADE_URL,
  tunnelMetrics: env.TUNNEL_METRICS,
  file: env.ADDRESS_FILE,
  proxyHosts: env.PROXY_HOSTS,
  proxies: env.TRUST_PROXY,
})

const hub = startHub({
  port,
  hostname: env.HOST ?? '127.0.0.1',
  webDir: env.WEB_DIR ?? join(import.meta.dir, '../../web/dist'),
  store,
  games,
  hidden: env.URCADE_DEV ? [] : ['highest'],
  ...(model ? { model: connect(model, env.THIS_COMPUTER) } : {}),
  ...(env.THIS_COMPUTER ? { thisComputer: env.THIS_COMPUTER } : {}),
  address: () => address.get(),
  waiting: () => address.waiting(),
  proxy: (ip) => address.proxy(ip),
})

// What people type into a browser on this computer, also when the hub runs in a container.
const local = `http://localhost:${env.PUBLIC_PORT ?? port}`
console.log(`Urcade is on ${local}`)
console.log(hub.model.ready ? 'The AI model is set up.' : 'No AI model yet. The games use their written questions and answers. You can choose one on the admin page.')
if (!hub.admins.any()) {
  // It ends up in the log, so it doesn't stay good for long.
  console.log(`\nOpen this link to run this server. It works once, within an hour:\n\n  ${local}/admin#${hub.admins.newLink(Date.now(), 60)}\n\nToo late? Start again, or run: docker compose exec hub bun run admin-link\n`)
}

address.watch(() => {
  const url = address.get()
  if (url) console.log(`Phones anywhere can use ${url}`)
  else if (address.waiting()) console.log("There's an address, but the internet doesn't know it yet. That takes seconds, on a busy evening up to half an hour. It comes by itself.")
  hub.addressChanged()
})

// One mistake shouldn't end the evening for everyone. The name is enough to find it, the message could be private.
process.on('uncaughtException', (e) => console.error(`something broke, going on: ${e.name} ${e.stack?.split('\n')[1]?.trim() ?? ''}`))
process.on('unhandledRejection', () => console.error('something broke, going on: a promise was rejected'))

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    address.stop()
    await hub.stop()
    store.close()
    process.exit(0)
  })
}
