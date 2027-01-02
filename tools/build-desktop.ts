// The program people download, for every system, from any computer:
//   bun run build && bun tools/build-desktop.ts <version> [windows-x64 macos-arm64 …]
// Each archive in out/ holds Urcade with the page inside, and Cloudflare's tunnel program as Cloudflare made it.
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import cloudflared from './cloudflared.json'
import { licenses } from './licenses.ts'

type System = { bun: string; tunnel: keyof typeof cloudflared.sha256 }

/** "baseline" also runs on processors from before 2013. */
export const SYSTEMS: Record<string, System> = {
  'windows-x64': { bun: 'bun-windows-x64-baseline', tunnel: 'cloudflared-windows-amd64.exe' },
  'macos-arm64': { bun: 'bun-darwin-arm64', tunnel: 'cloudflared-darwin-arm64.tgz' },
  'macos-x64': { bun: 'bun-darwin-x64-baseline', tunnel: 'cloudflared-darwin-amd64.tgz' },
  'linux-x64': { bun: 'bun-linux-x64-baseline', tunnel: 'cloudflared-linux-amd64' },
  'linux-arm64': { bun: 'bun-linux-arm64', tunnel: 'cloudflared-linux-arm64' },
}

const root = join(import.meta.dir, '..')
const out = join(root, 'out')

function run(command: string[], cwd = root): void {
  const p = Bun.spawnSync(command, { cwd, stdout: 'inherit', stderr: 'inherit' })
  if (!p.success) throw new Error(`${command.slice(0, 3).join(' ')} … failed`)
}

/** Cloudflare's file, or nothing: one that isn't exactly the one we tried never gets into an archive. */
async function tunnelFile(name: System['tunnel']): Promise<string> {
  const file = join(out, 'cache', `${cloudflared.version}-${name}`)
  const right = () => createHash('sha256').update(readFileSync(file)).digest('hex') === cloudflared.sha256[name]
  if (existsSync(file) && right()) return file
  const res = await fetch(`https://github.com/cloudflare/cloudflared/releases/download/${cloudflared.version}/${name}`)
  if (!res.ok) throw new Error(`${name}: ${res.status}`)
  mkdirSync(join(out, 'cache'), { recursive: true })
  writeFileSync(file, new Uint8Array(await res.arrayBuffer()))
  if (!right()) throw new Error(`${name} isn't the file we know. See tools/cloudflared.json`)
  return file
}

const readme = (version: string, windows: boolean) => `Urcade ${version}

Party games you play on your phones. https://github.com/ivanwe2/urcade

${
  windows
    ? `1. Unpack the whole zip first.
2. Open urcade.exe. Windows may say it doesn't know the program:
   "More info", then "Run anyway".`
    : `Open a terminal in this folder and type ./urcade
On a Mac you can also click "urcade" with the right button and choose Open.`
}

Its page opens in your browser. Open a room there, and let everyone scan the
code. Keep the window open while you play. Closing it stops Urcade.

"cloudflared" next to it is by Cloudflare. It gives your phones an address on
the internet, so nothing has to be set up in your router.
`

async function pack(name: string, version: string): Promise<string> {
  const system = SYSTEMS[name]
  if (!system) throw new Error(`"${name}" isn't one of ${Object.keys(SYSTEMS).join(', ')}`)
  const windows = name.startsWith('windows')
  const exe = windows ? '.exe' : ''
  const stage = join(out, 'stage', name)
  const folder = join(stage, 'urcade')
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })

  run([
    process.execPath, 'build', 'apps/desktop/src/main.ts', '--compile', `--target=${system.bun}`, `--outfile=${join(folder, `urcade${exe}`)}`,
    '--asset=apps/web/dist', '--minify-syntax', '--sourcemap=none', `--define=URCADE_VERSION=${JSON.stringify(version)}`,
    // It runs in whatever folder people start it in. What lies there is none of its business.
    '--no-compile-autoload-dotenv', '--no-compile-autoload-bunfig',
  ])

  const tunnel = await tunnelFile(system.tunnel)
  if (tunnel.endsWith('.tgz')) run(['tar', '-xzf', tunnel, '-C', folder, 'cloudflared'])
  else copyFileSync(tunnel, join(folder, `cloudflared${exe}`))
  for (const program of ['urcade', 'cloudflared']) chmodSync(join(folder, program + exe), 0o755)

  writeFileSync(join(folder, 'LICENSES.txt'), `${licenses(root)}\n${'-'.repeat(80)}\n${readFileSync(join(import.meta.dir, 'licenses-programs.txt'), 'utf8')}`)
  const text = readme(version, windows)
  writeFileSync(join(folder, 'README.txt'), windows ? text.replaceAll('\n', '\r\n') : text)

  const archive = join(out, `urcade-${name}${windows ? '.zip' : '.tar.gz'}`)
  rmSync(archive, { force: true })
  if (windows) run(['zip', '-q', '-r', '-X', archive, 'urcade'], stage)
  else run(['tar', '--owner=0', '--group=0', '--numeric-owner', '-czf', archive, 'urcade'], stage)
  return archive
}

/**
 * An install script for one version. The checksums are written into it, so there's one thing to trust: what
 * it downloads is what was there when the release was made, or nothing gets installed.
 */
export function installScript(template: string, version: string, sums: Record<string, string>): string {
  const values: Record<string, string> = { VERSION: version, ...sums }
  return template.replace(/@([\w-]+)@/g, (_, name: string) => {
    const value = values[name]
    if (name === 'VERSION' ? !/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/.test(value ?? '') : !/^[0-9a-f]{64}$/.test(value ?? '') || !SYSTEMS[name]) {
      throw new Error(`Nothing good to write for @${name}@`)
    }
    return value!
  })
}

if (import.meta.main) {
  const [version, ...names] = process.argv.slice(2)
  if (!version || !/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/.test(version)) {
    console.error('bun tools/build-desktop.ts <version, like 1.2.3> [the systems, or all of them]')
    process.exit(2)
  }
  if (!existsSync(join(root, 'apps/web/dist/index.html'))) throw new Error('First: bun run build')
  const sums: Record<string, string> = {}
  for (const name of names.length ? names : Object.keys(SYSTEMS)) {
    const archive = await pack(name, version)
    sums[name] = createHash('sha256').update(readFileSync(archive)).digest('hex')
    console.log(`${archive}  ${(Bun.file(archive).size / 1e6).toFixed(0)} MB`)
  }
  // Each script names every system of its kind, so there are none after building only some.
  if (Object.keys(SYSTEMS).every((name) => sums[name])) {
    for (const script of ['install.sh', 'install.ps1']) {
      writeFileSync(join(out, script), installScript(readFileSync(join(import.meta.dir, script), 'utf8'), version, sums))
    }
  }
}
