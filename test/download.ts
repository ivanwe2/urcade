// Tries the download the way a stranger does, on the system this runs on: installed with the one line from the
// README, played with, killed in the middle of a game, updated.
//   bun test/download.ts <folder with the archives and the install scripts> <their version>
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { AdminPage, interrupted, trial, until } from './evening.ts'

const [folder, version] = process.argv.slice(2)
if (!folder || !version) {
  console.error('bun test/download.ts <folder with the archives and the install scripts> <their version>')
  process.exit(2)
}
const windows = process.platform === 'win32'
const mac = process.platform === 'darwin'
const files = resolve(folder)
const top = realpathSync(mkdtempSync(join(tmpdir(), 'urcade-download-')))
/** A home of its own, with a space and letters that aren't English, as many people have. */
const home = join(top, 'Мария K')
const local = join(home, 'AppData', 'Local')
const roaming = join(home, 'AppData', 'Roaming')
const place = windows
  ? { programs: join(local, 'Programs'), start: join(local, 'Programs', 'Urcade', 'urcade.exe'), data: join(local, 'Urcade') }
  : { programs: join(home, '.local', 'lib'), start: join(home, '.local', 'bin', 'urcade'), data: join(home, mac ? 'Library/Application Support/Urcade' : '.local/share/urcade') }
const tunnel = join(place.programs, windows ? 'Urcade' : 'urcade', windows ? 'cloudflared.exe' : 'cloudflared')
/** Windows writes the way to one folder with short names or long ones. From our own folder on it's the same. */
const ours = (path: string) => path.slice(path.indexOf('urcade-download-'))
const { DATA_DIR: _, XDG_DATA_HOME: __, PORT: ___, ...given } = process.env
const env: Record<string, string | undefined> = {
  ...given,
  URCADE_NO_START: '1',
  ...(windows ? { USERPROFILE: home, LOCALAPPDATA: local, APPDATA: roaming, TEMP: join(home, 'Temp') } : { HOME: home }),
}

/** Windows' own language, told to write letters the way we read them. */
const powershell = (script: string) => ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${script}`]

async function run(command: string[]): Promise<{ code: number; said: string }> {
  const p = Bun.spawn(command, { env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited])
  return { code, said: `${out}\n${err}` }
}

/** The line from the README, with a folder on this computer as the release page. */
async function install(from: string): Promise<{ code: number; said: string }> {
  const page = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: (req) => new Response(Bun.file(join(from, new URL(req.url).pathname))) })
  env.URCADE_FROM = page.url.origin
  try {
    return await run(
      windows ? powershell(`irm ${page.url}install.ps1 | iex`) : ['sh', '-c', `curl -fsSL ${page.url}install.sh | sh`],
    )
  } finally {
    await page.stop(true)
  }
}

/** A running Urcade. */
class Program {
  said = ''
  readonly child
  constructor() {
    const cwd = join(top, 'somewhere')
    mkdirSync(cwd, { recursive: true })
    // It lies where they start Urcade, but it's for something else.
    writeFileSync(join(cwd, '.env'), 'PORT=1\nDATA_DIR=/nowhere\n')
    this.child = Bun.spawn([place.start, '--no-browser'], { cwd, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
    for (const stream of [this.child.stdout, this.child.stderr]) void this.read(stream)
  }
  private async read(stream: ReadableStream<Uint8Array>): Promise<void> {
    const decoder = new TextDecoder()
    for await (const chunk of stream) this.said += decoder.decode(chunk, { stream: true })
  }
  async link(): Promise<URL> {
    await until(`a link. It said: ${this.said}`, 20, () => /http:\S+\/admin#\S+\s/.test(this.said))
    return new URL(/http:\S+\/admin#\S+/.exec(this.said)![0])
  }
  async kill(): Promise<void> {
    this.child.kill('SIGKILL')
    await this.child.exited
  }
}

/** Whether a tunnel of ours is still running, on any port. */
async function tunnelRuns(): Promise<boolean> {
  const { said } = await run(windows ? powershell('(Get-Process cloudflared -ErrorAction SilentlyContinue).Path') : ['ps', '-Aww', '-o', 'args'])
  return said.includes(ours(tunnel))
}

let urcade: Program
let admin: AdminPage

const checks = {
  async 'A download that was tampered with is refused, and nothing is installed'() {
    const bad = join(top, 'bad')
    mkdirSync(bad)
    for (const name of readdirSync(files)) if (/^(install|urcade-)/.test(name)) copyFileSync(join(files, name), join(bad, name))
    for (const name of readdirSync(bad)) if (name.startsWith('urcade-')) appendFileSync(join(bad, name), 'x')
    const { said } = await install(bad)
    rmSync(bad, { recursive: true })
    if (!said.includes("isn't the file we released")) throw new Error(`it said: ${said}`)
    if (existsSync(place.start) || readdirSync(place.programs, { withFileTypes: true }).length > 0) throw new Error('something was left behind')
  },

  async 'Installed with one line'() {
    const { code, said } = await install(files)
    if (code !== 0 || !said.includes('Installed')) throw new Error(`code ${code}: ${said}`)
    if (readdirSync(place.programs).length !== 1) throw new Error(`left behind: ${readdirSync(place.programs)}`)
    if (windows) {
      const read = `(New-Object -ComObject Shell.Application).NameSpace('${join(roaming, 'Microsoft\\Windows\\Start Menu\\Programs')}').ParseName('Urcade.lnk').GetLink.Path`
      const link = (await run(powershell(read))).said.trim()
      if (ours(link) !== ours(place.start)) throw new Error(`the Start menu leads to: ${link}`)
    }
    const mine = (await run([place.start, '--version'])).said.trim()
    if (mine !== version) throw new Error(`it says it's ${mine}`)
    const theirs = await run([tunnel, '--version'])
    if (theirs.code !== 0) throw new Error(`Cloudflare's program doesn't run here: ${theirs.said}`)
  },

  async 'Started: its page, its data in the right place, and the settings lying around left alone'() {
    urcade = new Program()
    const link = await urcade.link()
    admin = new AdminPage(link.origin)
    await admin.claim(link.hash.slice(1))
    const page = await (await fetch(link.origin)).text()
    const script = /src="(\/assets\/[^"]+\.js)"/.exec(page)?.[1]
    if (!script || (await fetch(link.origin + script)).status !== 200) throw new Error("the page isn't in the program")
    if (!existsSync(join(place.data, 'urcade.sqlite'))) throw new Error(`no data in ${place.data}`)
    // Seen now, so that not seeing it later means something.
    await until('the tunnel runs', 15, tunnelRuns)
  },

  async 'Started twice: the second one shows the first one’s page and ends'() {
    const second = new Program()
    const link = await second.link()
    if ((await second.child.exited) !== 0 || link.origin !== admin.hub || !second.said.includes('running already')) throw new Error(second.said)
  },

  async 'Killed in the middle of a game and started again. All 5 players finished it'() {
    let left = false
    await interrupted(admin, async () => {
      await urcade.kill()
      for (let i = 0; i < 50 && (left = await tunnelRuns()); i++) await Bun.sleep(100)
      urcade = new Program()
      if ((await urcade.link()).origin !== admin.hub) throw new Error('it came back somewhere else')
    })
    await until('the tunnel runs again', 15, tunnelRuns)
    if (left) throw new Error('the tunnel was still open after Urcade was gone')
  },

  async 'The computer stays awake while a room is open'() {
    if (!windows && !mac) return 'not tried on Linux'
    const asks = async () => (await run(windows ? ['powercfg', '/requests'] : ['pmset', '-g', 'assertions'])).said
    const has = async () => (windows ? /urcade\.exe/i : /caffeinate/).test(await asks())
    const { room } = await admin.post('/api/admin', { do: 'open', lang: 'en' })
    await until(`Urcade among those that keep it awake: ${await asks()}`, 15, has)
    await admin.post('/api/admin', { do: 'close', room })
    await until('Urcade lets it sleep again', 15, async () => !(await has()))
    return ''
  },

  async 'Updated while it runs'() {
    const { code, said } = await install(files)
    if (windows ? !said.includes('Urcade is running') : code !== 0) throw new Error(`code ${code}: ${said}`)
    if (!existsSync(place.start)) throw new Error('now there is none at all')
    return windows ? 'Windows asks to close it first' : ''
  },

  async 'Closed: it says goodbye and takes the tunnel with it'() {
    if (windows) await urcade.kill() // there's no window to close here
    else {
      urcade.child.kill('SIGHUP')
      if ((await urcade.child.exited) !== 0) throw new Error(`code ${urcade.child.exitCode}: ${urcade.said}`)
    }
    await until('the tunnel ends', 5, async () => !(await tunnelRuns()))
    const { code, said } = await install(files)
    if (code !== 0) throw new Error(`the update after that: ${said}`)
  },
}

let well = false
try {
  for (const dir of windows ? [local, join(home, 'Temp'), join(roaming, 'Microsoft/Windows/Start Menu/Programs')] : [home]) mkdirSync(dir, { recursive: true })
  mkdirSync(place.programs, { recursive: true })
  well = await trial(
    Object.entries(checks).map(([what, check]) => async () => {
      try {
        const more = await check()
        return more ? `${what} (${more})` : what
      } catch (e) {
        throw new Error(`${what}\n      ${(e as Error).message}`)
      }
    }),
  )
  if (!well) console.log((urcade!?.said ?? '').replace(/admin#\S+/g, 'admin#…'))
} finally {
  await urcade!?.kill()
  // Windows lets go of files a moment after the program is gone.
  rmSync(top, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
process.exit(well ? 0 : 1)
