import { mkdirSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createRandom, seedFrom } from '@urcade/sdk'
import { phoneView } from '@urcade/engine'
import { chromium, devices, webkit, type Page } from '@playwright/test'
import { games, langOf, optionsOf, parse, run, stop, TestTable } from './table.ts'

const usage = `bun run shots <game> [-n PLAYERS] [--lang bg|en] [--options a=b,c=d]
    Pictures of every phase on a small Android phone and an iPhone, and what's wrong with the layout.
bun run shots kit
    Pictures of every part in @urcade/ui.`

const root = join(import.meta.dir, '..')
const { game, flags } = parse(process.argv.slice(2), ['-n', '--lang', '--options'], usage)
if (game !== 'kit' && !games[game]) stop(`There is no "${game}". There are: ${Object.keys(games).join(', ')}, kit`, usage)

const lang = langOf(flags)
const out = join(root, 'shots', game)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const [cr, wk] = await Promise.all([chromium.launch(), webkit.launch()])
const small = await (await cr.newContext({ ...devices['Pixel 7'], viewport: { width: 320, height: 568 }, locale: lang })).newPage()
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']!
const phone = await (await wk.newContext({ ...iphone, locale: lang })).newPage()
const pages = [
  { size: 'small', page: small },
  { size: 'iphone', page: phone },
]

const wrong = new Set<string>()
const known = new Set<string>()
const files: string[] = []
for (const { size, page } of pages) {
  page.on('pageerror', (e) => wrong.add(`${size}: the page broke: ${e.message}`))
  page.on('console', (m) => {
    // Playwright's own style for screenshots, and a setting that only Chromium knows.
    if (m.type() === 'error' && !/stylesheet|interactive-widget/.test(m.text())) wrong.add(`${size}: ${m.text().slice(0, 200)}`)
  })
}

/** What a picture shows only to somebody who looks closely. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    const over = document.documentElement.scrollWidth - innerWidth
    if (over > 0) found.push(`scrolls sideways by ${over} px`)
    const name = (e: Element) => `"${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`
    for (const e of document.querySelectorAll('button, a, input')) {
      const { width, height } = e.getBoundingClientRect()
      if (height > 0 && (height < 44 || width < 40)) found.push(`${name(e)} is only ${Math.round(width)}×${Math.round(height)} px, a finger needs 44`)
    }
    // A row that scrolls sideways on purpose may go on beyond the edge.
    const inRow = (e: Element | null): boolean => e !== null && e !== document.body && (/auto|scroll/.test(getComputedStyle(e).overflowX) || inRow(e.parentElement))
    for (const e of document.querySelectorAll('body *')) {
      const box = e.getBoundingClientRect()
      if (e.children.length === 0 && e.textContent?.trim() && box.width > 0 && (box.right > innerWidth + 1 || box.left < -1) && !inRow(e)) found.push(`${name(e)} hangs over the edge`)
    }
    for (const e of document.querySelectorAll('main input, main textarea')) {
      if (Number.parseFloat(getComputedStyle(e).fontSize) < 16) found.push(`${name(e)} has text under 16 px, so iPhones zoom in`)
    }
    return found
  })

let count = 0
async function shoot(what: string): Promise<void> {
  count++
  for (const { size, page } of pages) {
    const file = join(out, `${String(count).padStart(2, '0')}-${what}-${size}.png`)
    await page.screenshot({ path: file, fullPage: true })
    files.push(file)
    for (const problem of await measure(page)) {
      // Once is enough for something that's wrong on every screen.
      if (known.has(size + problem)) continue
      known.add(size + problem)
      wrong.add(`${what}, ${size}: ${problem}`)
    }
  }
}

/** Everything on one picture. */
async function sheet(): Promise<string> {
  const page = await cr.newPage({ viewport: { width: 1600, height: 900 } })
  const images = await Promise.all(
    files.map(async (f) => `<figure><img src="data:image/png;base64,${Buffer.from(await Bun.file(f).arrayBuffer()).toString('base64')}"><figcaption>${f.split('/').at(-1)}</figcaption></figure>`),
  )
  await page.setContent(`<style>body{margin:12px;background:#777;font:12px sans-serif;display:flex;flex-wrap:wrap;gap:12px;align-items:start}figure{margin:0;width:210px}img{width:100%}</style>${images.join('')}`)
  const file = join(out, 'all.png')
  await page.screenshot({ path: file, fullPage: true })
  return file
}

if (game === 'kit') {
  const { createServer } = await import('vite')
  const vite = await createServer({ configFile: join(root, 'apps/web/vite.config.ts'), logLevel: 'error', server: { port: 8093, host: '127.0.0.1' } })
  await vite.listen()
  for (const { page } of pages) {
    await page.goto('http://127.0.0.1:8093/kit')
    await page.getByText('<Avatar>').waitFor()
    await page.waitForTimeout(1500)
  }
  await shoot('kit')
  await vite.close()
} else {
  await run('bun', 'run', 'build')
  const table = new TestTable(game, lang, 0)
  const names = lang === 'bg' ? ['Александра-Ви', 'Жоро'] : ['Maximiliana-Jo', 'Al']
  for (const [i, { page }] of pages.entries()) {
    await page.goto(`${table.url}/r/${table.code}`)
    await page.locator('#name').fill(names[i]!)
    await page.locator('form button[type=submit]').click()
    await page.locator('#name').waitFor({ state: 'detached' })
  }
  const own = table.room.seats.map((s) => s.device!)
  const { players, bot } = games[game]!
  const n = Math.min(players[1], Math.max(players[0], Number(flags.n ?? Math.max(players[0], 6))))
  await table.seatBots(n - own.length, [2500, 4000])
  table.start(optionsOf(flags))

  const random = createRandom(seedFrom(5))
  const seen = new Set<string>()
  /**
   * A phase can look different after another one: a reveal after a question isn't the one after a number.
   * Or with something else on the screen: a question with a photo isn't one without.
   */
  const ways = new Set<string>()
  let before = ''
  const until = Date.now() + 360_000
  while (table.room.status === 'playing' && Date.now() < until) {
    const { phase, phaseNo } = table.room.running!
    const still = () => table.room.running?.phaseNo === phaseNo && table.room.status === 'playing'
    const shown = Object.entries(phoneView(table.room, own[0]!, Date.now(), games).play?.view ?? {}).flatMap(([name, value]) => (value === null ? [] : [name]))
    const way = `${before}>${phase} ${shown.sort()}`
    const first = !ways.has(way)
    const name = seen.has(phase) ? `${phase}-after-${before}` : phase
    ways.add(way)
    seen.add(phase)
    before = phase
    if (first) {
      await Bun.sleep(900)
      if (still()) await shoot(name)
    }
    // The two phones play as well, one after the other, so there is a picture of "I'm done".
    for (const device of own) {
      const seat = phoneView(table.room, device, Date.now(), games)
      const play = seat.play
      if (!play?.may || !still()) continue
      const choice = bot(play.view, {
        players: seat.people.map(({ id, name }) => ({ id, name })),
        present: seat.people.filter((p) => p.here !== 'gone').map((p) => p.id),
        moved: play.moved, phase: play.phase, lang: seat.lang, options: play.options, player: seat.you, random,
      })
      if (choice) table.move(device, choice.move, choice.input)
      if (first && choice && device === own[0]) {
        await Bun.sleep(300)
        if (still()) await shoot(`${name}-moved`)
      }
    }
    // Let the bots finish. Then don't wait for the clock, except once, to see a slow reveal to its end.
    const patience = Date.now() + (first ? 9000 : 4500)
    while (still() && Date.now() < patience) await Bun.sleep(100)
    if (still() && first && (games[game]!.phases as Record<string, { moves?: object }>)[phase]?.moves === undefined) await shoot(`${name}-later`)
    if (still()) table.host({ do: 'skip' })
    await Bun.sleep(50)
  }
  if (table.room.status === 'results') {
    await Bun.sleep(5000) // the podium takes its time
    await shoot('results')
  } else wrong.add('the game wasn\'t over after 6 minutes, so some pictures may be missing')
  const never = Object.keys(games[game]!.phases).filter((p) => !seen.has(p))
  if (never.length) console.log(`Not seen in this game: ${never.join(', ')}`)
  for (const line of table.broke) wrong.add(line)
  // The phones first, or they complain that the server is gone.
  await Promise.all(pages.map(({ page }) => page.context().close()))
  await table.end()
}

console.log(`${files.length} pictures in ${relative(process.cwd(), out)}/. All of them on one: ${relative(process.cwd(), await sheet())}`)
console.log(wrong.size ? `\nLook at these:\n${[...wrong].map((w) => `- ${w}`).join('\n')}` : 'No layout mistakes found. Look at the pictures anyway.')
await Promise.all([cr.close(), wk.close()])
process.exit(wrong.size ? 1 : 0)
