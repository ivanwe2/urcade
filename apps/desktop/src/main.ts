import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { games } from '../../../games/index.ts'
import { Address } from '../../hub/src/address.ts'
import { Admins } from '../../hub/src/admin.ts'
import { startHub, type Hub, type Way } from '../../hub/src/server.ts'
import { Store } from '../../hub/src/store.ts'
import { Awake } from './awake.ts'
import { openBrowser } from './browser.ts'
import { dataFolder } from './folder.ts'
import { findHomeAddress, taken } from './network.ts'
import { onlyOne, whereItRuns } from './only-one.ts'
import { Tunnel } from './tunnel.ts'
import { Ways } from './ways.ts'

// Urcade as a program: start it, and the page to run the evening opens in the browser.

/** Written in when the program is built, see tools/build-desktop.ts. */
declare const URCADE_VERSION: string
const built = typeof URCADE_VERSION === 'string'
const version = built ? URCADE_VERSION : 'dev'

const HELP = `Urcade ${version}: party games on your friends' phones

  urcade                start it, and open its page in the browser
  urcade --no-browser   only show the link
  urcade --version

DATA_DIR is the folder where it keeps its rooms and settings, PORT the port it uses.`

const args = process.argv.slice(2)
const unknown = args.filter((a) => !['--no-browser', '--version', '--help', '-h'].includes(a))
if (args.includes('--version')) {
  console.log(version)
  process.exit(0)
}
if (args.includes('--help') || args.includes('-h') || unknown.length > 0) {
  console.log(HELP)
  process.exit(unknown.length > 0 ? 2 : 0)
}

/** On Windows the window closes with the program, and takes the reason with it. */
async function giveUp(why: string): Promise<never> {
  console.error(`\n${why}\n`)
  if (process.platform === 'win32' && process.stdin.isTTY) {
    console.error('Press Enter to close this window.')
    for await (const _ of console) break
  }
  process.exit(1)
}

const { env } = process
const data = env.DATA_DIR ?? dataFolder({ platform: process.platform, env, home: homedir() })
const database = join(data, 'urcade.sqlite')

/** Whoever sits at this computer runs the server, so every start opens the page with a link that works once. */
async function openPage(port: number, link: string): Promise<void> {
  const url = `http://localhost:${port}/admin#${link}`
  console.log(`Your page, on this computer:\n\n  ${url}\n`)
  if (!args.includes('--no-browser') && !(await openBrowser(url))) console.log("The browser didn't open by itself. Copy the link into it.\n")
}

async function start(): Promise<void> {
  mkdirSync(data, { recursive: true, mode: 0o700 })
  const lock = onlyOne(data)
  if (!lock) {
    const running = await whereItRuns(data)
    if (!running) return giveUp("Urcade is running already, but it doesn't say where. Close its window, or restart this computer.")
    console.log(`Urcade ${running.version} is running already.${running.version === version ? '' : ` To use ${version}, close its window first.`}`)
    const store = new Store(database)
    const link = new Admins(store).newLink(Date.now())
    store.close()
    return openPage(running.port, link)
  }

  const store = new Store(database)
  // Next to Urcade, as it comes out of the zip.
  const program = env.CLOUDFLARED ?? join(dirname(realpathSync(process.execPath)), process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared')
  const config = join(data, 'cloudflared.yml')
  writeFileSync(config, '')
  const tunnel = new Tunnel({ program: existsSync(program) ? [program] : null, config })
  const address = new Address({ tunnelMetrics: () => tunnel.metrics })

  let ways: Ways | null = null
  const hubOn = (port: number) =>
    startHub({
      port,
      // Inside the program, the folder has only its own name.
      webDir: join(import.meta.dir, built ? 'dist' : '../../web/dist'),
      store,
      games,
      hidden: ['highest'],
      address: () => address.get(),
      waiting: () => address.waiting(),
      way: {
        show: () => ways!.show(),
        set: (way) => ways!.set(way),
      },
    })
  const { hub, port } = await onFreePort(hubOn, env.PORT ? [Number(env.PORT)] : [store.setting<number>('port') ?? 8080, 8080, 8081, 8082, 8083, 0])
  // The same one next time: phones on the Wi-Fi have it in their address.
  if (!env.PORT && store.setting('port') !== port) store.setSetting('port', port)

  ways = new Ways({
    port,
    tunnel,
    listen: (at) => hub.listen(at),
    async show(url) {
      address.use(url)
      await address.look()
      hub.addressChanged()
    },
    findHome: findHomeAddress,
    saved: () => store.setting<Way>('way'),
    save: (way) => store.setSetting('way', way),
  })
  const { rooms, admins } = hub

  lock.tell({ port, version })
  console.log(`Urcade ${version} is running. Keep this window open while you play, and close it to stop.\n`)
  await ways.start()
  if (ways.show().internet === 'missing') {
    console.log("Cloudflare's program isn't next to Urcade, so there's no address on the internet, only on your Wi-Fi.")
    console.log('Did you start Urcade inside the zip? Unpack it first.\n')
  }
  address.watch(() => {
    const url = address.get()
    if (url) console.log(`Phones can use ${url}`)
    else if (address.waiting()) console.log('A public address is on its way. That takes seconds, on a busy evening up to half an hour.')
    hub.addressChanged()
  }, 3000)
  const awake = new Awake()
  const awakeTimer = setInterval(() => awake.set(rooms.overview().length > 0), 5000)

  // One mistake shouldn't end the evening for everyone. The name is enough to find it, the message could be private.
  process.on('uncaughtException', (e) => console.error(`something broke, going on: ${e.name} ${e.stack?.split('\n')[1]?.trim() ?? ''}`))
  process.on('unhandledRejection', () => console.error('something broke, going on: a promise was rejected'))

  // Closing the window is SIGHUP, on Windows too.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.once(signal, async () => {
      clearInterval(awakeTimer)
      awake.set(false)
      address.stop()
      await ways.stop()
      await hub.stop()
      store.close()
      lock.release()
      process.exit(0)
    })
  }

  await openPage(port, admins.newLink(Date.now(), 60))
}

async function onFreePort(startOn: (port: number) => Hub, ports: number[]): Promise<{ hub: Hub; port: number }> {
  for (const wanted of new Set(ports)) {
    if (wanted !== 0 && (await taken(wanted))) continue
    try {
      const hub = startOn(wanted)
      return { hub, port: Number(hub.url.port) }
    } catch (e) {
      if ((e as { code?: string }).code !== 'EADDRINUSE') throw e
    }
  }
  return giveUp(`Another program uses port ${ports.join(', ')} already.`)
}

await start().catch((e: Error) => giveUp(`Urcade can't start: ${e.message}`))
