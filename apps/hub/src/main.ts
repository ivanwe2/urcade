import { join } from 'node:path'
import { startHub } from './server.ts'

const hub = startHub({
  port: Number(process.env.PORT ?? 8080),
  hostname: process.env.HOST ?? '127.0.0.1',
  webDir: process.env.WEB_DIR ?? join(import.meta.dir, '../../web/dist'),
})
console.log(`Urcade is on ${hub.url}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await hub.stop()
    process.exit(0)
  })
}
