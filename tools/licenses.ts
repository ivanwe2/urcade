// The LICENSES.txt for a release: our own licence, then the licence of every
// npm package that ships with us, so their text travels with the program.
//   bun tools/licenses.ts > LICENSES.txt
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'

type Pkg = {
  name?: string
  version?: string
  license?: unknown
  dependencies?: Record<string, string>
}

type Found = { name: string; version: string; dir: string; pkg: Pkg }

const licenceName = /^(licen[cs]e|copying)(\.|-|$)/i
const noticeName = /^notice/i
const separator = '-'.repeat(80)

export function licenses(folder: string): string {
  const root = realpathSync(folder)
  const blocks = [`Urcade\n${readFileSync(join(root, 'LICENSE'), 'utf8').trimEnd()}`]
  for (const found of collect(root)) blocks.push(block(found))
  return blocks.join(`\n${separator}\n`) + '\n'
}

function block(found: Found): string {
  const license = licenseText(found.pkg)
  const heading = license ? `${found.name} ${found.version} (${license})` : `${found.name} ${found.version}`
  return `${heading}\n${body(found, license)}`
}

function body(found: Found, license: string | undefined): string {
  const files = licenceFiles(found.dir)
  if (files.length === 0) {
    // The text is missing, but the package still says what it is under.
    if (license) return `No licence file in the package. Its package.json says: ${license}`
    throw new Error(`No licence file in the package ${found.name}`)
  }
  return files.map((file) => readFileSync(join(found.dir, file), 'utf8').trimEnd()).join('\n')
}

function licenceFiles(dir: string): string[] {
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort()
  const licence = names.find((name) => licenceName.test(name))
  const notice = names.find((name) => noticeName.test(name))
  // A NOTICE carries obligations the licence file alone does not.
  return [licence, notice].filter((name): name is string => name !== undefined)
}

function licenseText(pkg: Pkg): string | undefined {
  if (typeof pkg.license === 'string') return pkg.license
  if (pkg.license && typeof pkg.license === 'object' && typeof (pkg.license as { type?: unknown }).type === 'string') {
    return (pkg.license as { type: string }).type
  }
  return undefined
}

function collect(root: string): Found[] {
  const found: Found[] = []
  const seen = new Set<string>()
  const queue: { from: string; name: string; range: string }[] = []
  for (const dir of seedDirs(root)) {
    const pkg = readPkg(dir)
    for (const [name, range] of Object.entries(pkg.dependencies ?? {})) {
      if (!range.startsWith('workspace:')) queue.push({ from: dir, name, range })
    }
  }
  while (queue.length > 0) {
    const next = queue.shift()!
    const dir = findPackage(next.from, next.name, root)
    if (!dir) throw new Error(`Package ${next.name} is not installed`)
    const pkg = readPkg(dir)
    const name = pkg.name ?? next.name
    const version = pkg.version ?? 'unknown'
    const key = `${name}@${version}`
    if (seen.has(key)) continue
    seen.add(key)
    found.push({ name, version, dir, pkg })
    for (const [dep, range] of Object.entries(pkg.dependencies ?? {})) {
      if (!range.startsWith('workspace:')) queue.push({ from: dir, name: dep, range })
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
}

function seedDirs(root: string): string[] {
  const dirs = [root]
  for (const group of ['packages', 'apps', 'games']) {
    const base = join(root, group)
    if (!existsSync(base)) continue
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      if (entry.isDirectory() && existsSync(join(base, entry.name, 'package.json'))) dirs.push(join(base, entry.name))
    }
  }
  return dirs
}

function findPackage(from: string, name: string, root: string): string | undefined {
  // Nearest node_modules wins, so a nested copy beats the one at the top.
  let dir = from
  for (;;) {
    const candidate = join(dir, 'node_modules', ...name.split('/'))
    // Bun keeps every package in a folder of its own, with links to what it needs lying next to the real one.
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate)
    if (dir === root) return undefined
    const parent = dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

function readPkg(dir: string): Pkg {
  return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Pkg
}

if (import.meta.main) {
  try {
    process.stdout.write(licenses(process.cwd()))
  } catch (e) {
    console.error((e as Error).message)
    process.exit(2)
  }
}
