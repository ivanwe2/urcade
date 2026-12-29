import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const usage = `bun run new-game <id> ["Name in English"] ["Име на български"]
    A folder with a small game that works, and its place in the catalogues. Then change it into yours.
    The id has only small letters and digits, such as "liars".`

const root = join(import.meta.dir, '..')

/** Adds a game to games/index.ts and games/screens.ts. */
export function register(id: string, index: string, screens: string): { index: string; screens: string } {
  const after = (source: string, line: string) => {
    const imports = [...source.matchAll(/^import .*$/gm)]
    const last = imports.at(-1)!
    const at = last.index + last[0].length
    return `${source.slice(0, at)}\n${line}${source.slice(at)}`
  }
  const newIndex = after(index, `import ${id} from './${id}/game.ts'`).replace(/ \}\s*$/, `, ${id} }\n`)
  const newScreens = after(screens, `import { text as ${id} } from './${id}/text.ts'`).replace(/\n\}\s*$/, `\n  ${id}: { text: ${id}, Phone: lazy(() => import('./${id}/Phone.tsx')) },\n}\n`)
  return { index: newIndex, screens: newScreens }
}

export function fill(source: string, id: string, en: string, bg: string): string {
  return source
    .replaceAll("'template'", `'${id}'`)
    .replaceAll('game-template', `game-${id}`)
    .replaceAll("en: 'Template', bg: 'Шаблон'", `en: ${JSON.stringify(en)}, bg: ${JSON.stringify(bg)}`)
    .replaceAll('# Template', `# ${en}`)
}

if (import.meta.main) {
  const [id = '', en = id.charAt(0).toUpperCase() + id.slice(1), bg = en] = process.argv.slice(2)
  const fail = (why: string): never => {
    console.error(`${why}\n\n${usage}`)
    process.exit(2)
  }
  if (!/^[a-z][a-z0-9]{1,19}$/.test(id) || ['template', 'index', 'screens', 'default', 'new', 'lazy', 'text', 'games'].includes(id)) fail(`"${id}" can't be an id.`)
  const to = join(root, 'games', id)
  // A deleted game can leave its node_modules behind, because git ignores them.
  if (existsSync(to) && readdirSync(to).some((f) => f !== 'node_modules')) fail(`games/${id} is there already.`)

  mkdirSync(to, { recursive: true })
  const from = join(import.meta.dir, 'template')
  for (const file of readdirSync(from).filter((f) => f !== 'node_modules')) writeFileSync(join(to, file), fill(readFileSync(join(from, file), 'utf8'), id, en, bg))
  const [index, screens] = ['games/index.ts', 'games/screens.ts'].map((f) => join(root, f)) as [string, string]
  const done = register(id, readFileSync(index, 'utf8'), readFileSync(screens, 'utf8'))
  writeFileSync(index, done.index)
  writeFileSync(screens, done.screens)

  const install = Bun.spawnSync(['bun', 'install'], { cwd: root })
  if (install.exitCode !== 0) console.error(`bun install failed. Run it yourself:\n${install.stderr.toString()}`)
  console.log(`games/${id} is a game now. Change it into yours, RULES.md first.

  bun run check:games ${id}     random games, and what's wrong
  bun run try ${id}             play it with bots
  bun run shots ${id}           pictures of every phase

How it all works: docs/making-a-game.md`)
}
