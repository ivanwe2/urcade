import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, devices, type BrowserContext, type Page } from '@playwright/test'
import { run, TestTable } from './table.ts'

// The picture at the top of the README: four phones in the middle of an evening. Nobody in it is real.
//   ./dev bun tools/cover.ts

const root = join(import.meta.dir, '..')
const people = [
  ['Mia', 'fox'],
  ['Leo', 'owl'],
  ['Nora', 'panda'],
  ['Sam', 'bear'],
  ['Ada', 'cat'],
  ['Max', 'frog'],
] as const
const answers = [
  'go back and unsend one message',
  'i would still be late',
  'bet on every final since 1990',
  'sell it the same evening',
  'buy bitcoin, forget the password',
  'see dinosaurs, regret it at once',
]

await run('bun', 'run', 'build')
const browser = await chromium.launch()
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']!

type Scene = { table: TestTable; seats: string[]; page: Page; until(phase: string): Promise<void> }

/** A room with all six of them. The picture is taken on the phone of the first one. */
async function scene(game: string, play: (s: Scene) => Promise<void>): Promise<string> {
  const table = new TestTable(game, 'en', 0, { hidden: ['highest'], address: 'https://urcade.example' })
  const phones: BrowserContext[] = []
  const pages: Page[] = []
  for (const [name, avatar] of people) {
    const phone = await browser.newContext({ ...iphone, viewport: { width: 375, height: 760 }, locale: 'en' })
    const page = await phone.newPage()
    await page.addInitScript(([n, a]) => {
      localStorage.setItem('urcade.name', n!)
      localStorage.setItem('urcade.avatar', a!)
    }, [name, avatar])
    await page.goto(`${table.url}/r/${table.code}`)
    await page.getByRole('button', { name: `Join as ${name}` }).click()
    phones.push(phone)
    pages.push(page)
    while (table.room.seats.length < phones.length) await Bun.sleep(50)
  }
  const page = pages[0]!
  const seats = table.room.seats.map((s) => s.device!)
  await play({
    table,
    seats,
    page,
    async until(phase) {
      for (let i = 0; i < 300 && table.room.running?.phase !== phase; i++) await Bun.sleep(50)
      if (table.room.running?.phase !== phase) throw new Error(`${game} never got to "${phase}", it's in "${table.room.running?.phase}"`)
    },
  })
  await page.waitForTimeout(1500)
  const picture = await page.screenshot()
  await Promise.all(phones.map((p) => p.close()))
  await table.end()
  return `data:image/png;base64,${picture.toString('base64')}`
}

const pictures = [
  await scene('whobot', async () => {}),

  await scene('whobot', async ({ table, seats, until }) => {
    table.start()
    await until('prepare')
    seats.forEach((s, i) => table.move(s, 'question', { question: i === 0 ? 'What would @Leo do with a time machine?' : '', topic: '' }))
    await until('mix')
    table.host({ do: 'skip' })
    await until('write')
    seats.forEach((s, i) => table.move(s, 'answer', { text: answers[i] }))
    await until('vote')
  }),

  await scene('mafia', async ({ table, seats, page, until }) => {
    table.start()
    await until('deal')
    for (const s of seats) table.move(s, 'ready', {})
    await until('night')
    await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Sam' }).click()
  }),

  await scene('quiz', async ({ table, seats, until }) => {
    table.start({ teams: '3' })
    await until('teams')
    seats.forEach((s, i) => table.move(s, 'join', { team: i % 3 }))
    await until('stage')
  }),
]

const page = await browser.newPage({ viewport: { width: 1600, height: 820 } })
await page.setContent(`<style>
  body { margin: 0; height: 820px; display: flex; justify-content: center; align-items: center; gap: 36px;
    background: radial-gradient(120% 90% at 50% 110%, #7a3d12 0%, #2a170c 45%, #120d0a 100%) }
  div { padding: 9px; border-radius: 46px; background: #060504; box-shadow: 0 0 0 2px #4a3a2e, 0 24px 60px #000a }
  div:nth-child(odd) { translate: 0 -14px } div:nth-child(even) { translate: 0 14px }
  img { display: block; width: 336px; border-radius: 38px }
</style>${pictures.map((src) => `<div><img src="${src}"></div>`).join('')}`)
mkdirSync(join(root, 'docs/images'), { recursive: true })
const file = join(root, 'docs/images/cover.jpg')
await page.screenshot({ path: file, type: 'jpeg', quality: 88 })
await browser.close()
console.log(`docs/images/cover.jpg, ${Math.round(Bun.file(file).size / 1024)} KB`)
process.exit(0)
