import { chromium, expect, test, webkit, type Browser, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { HubProcess } from './hub.ts'
import { FakeModel } from './model.ts'
import { Party } from './party.ts'

// iPhones run WebKit, Android phones Chromium. Every test has both in one room.

let hub: HubProcess
let party: Party
let browsers: Browser[] = []
let host: Page
let guest: Page

test.beforeAll(async () => {
  browsers = await Promise.all([webkit.launch(), chromium.launch()])
})
test.afterAll(async () => {
  for (const b of browsers) await b.close()
})
test.beforeEach(async ({}, info) => {
  hub = new HubProcess(18200 + info.parallelIndex)
  await hub.start()
  party = new Party(hub.url)
  host = await party.phone(browsers[0]!, 'iPhone 13 Mini')
  guest = await party.phone(browsers[1]!, 'Pixel 7')
  await party.open(host, hub.adminLink)
  await party.join(host, 'Иван')
  await party.join(guest, 'Мария')
  await expect(host.getByText('Мария')).toBeVisible()
})
test.afterEach(async () => {
  await party.close()
  await hub.end()
})

const start = async () => {
  await host.getByRole('button', { name: /Най-високото/ }).click()
  await host.getByRole('button', { name: 'Започвай' }).click()
  for (const p of [host, guest]) await expect(p.getByRole('heading', { name: 'Избери число' })).toBeVisible()
}
const pick = (p: Page, n: number) => p.getByRole('button', { name: String(n), exact: true }).click()

test('a whole game, from the link to the podium', async () => {
  await start()
  for (let round = 1; round <= 3; round++) {
    await expect(host.getByText(`Рунд ${round} от 3`)).toBeVisible({ timeout: 15_000 })
    await pick(host, 9)
    await pick(guest, 4)
    await expect(guest.getByRole('heading', { name: 'Точка за Иван' })).toBeVisible()
  }
  await expect(guest.getByRole('heading', { name: 'Тази вечер' })).toBeVisible({ timeout: 15_000 })
  await expect(guest.getByRole('button', { name: 'Още веднъж' })).toHaveCount(0) // only for the host
  await host.getByRole('button', { name: 'Към стаята' }).click()
  await expect(guest.getByRole('img', { name: /Сканирай/ })).toBeVisible()
})

test('the server is killed in the middle, and everyone goes on', async () => {
  await start()
  await pick(guest, 7)
  await hub.kill()
  await expect(guest.getByText('Свързване…')).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Избери число' })).toBeVisible() // the screen stays
  await hub.start()
  await expect(guest.getByText('Свързване…')).toHaveCount(0, { timeout: 10_000 })
  await expect(host.getByText('Свързване…')).toHaveCount(0, { timeout: 10_000 })
  await expect(guest.getByRole('button', { name: '7', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await pick(host, 9)
  await expect(guest.getByRole('heading', { name: 'Точка за Иван' })).toBeVisible()
})

test('a tap without a network arrives when it is back', async () => {
  await start()
  await guest.context().setOffline(true)
  await guest.evaluate(() => dispatchEvent(new Event('online'))) // the old socket is dropped
  await expect(guest.getByText('Свързване…')).toBeVisible()
  await pick(guest, 8)
  await guest.context().setOffline(false)
  await pick(host, 3)
  await expect(host.getByRole('heading', { name: 'Точка за Мария' })).toBeVisible({ timeout: 15_000 })
})

test('a reload and a second tab keep one seat', async () => {
  await guest.reload()
  await expect(guest.getByText('Мария')).toBeVisible()
  const second = await guest.context().newPage()
  await second.goto(guest.url())
  await expect(second.getByText('Мария')).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Отворено е в друг раздел' })).toBeVisible()
  await guest.getByRole('button', { name: 'Продължи тук' }).click()
  await expect(second.getByRole('heading', { name: 'Отворено е в друг раздел' })).toBeVisible()
  await expect(host.getByText('2 души')).toBeVisible()
})

test('a seat moves to a new phone with a code', async () => {
  await start()
  await pick(guest, 7)
  await host.getByRole('button', { name: 'Меню' }).click()
  await host.getByRole('dialog').getByRole('button', { name: 'Мария' }).click()
  await host.getByRole('button', { name: 'Премести на друг телефон' }).click()
  const code = (await host.getByText(/^[A-Z]{8}$/).textContent())!
  const fresh = await party.phone(browsers[1]!, 'Pixel 7')
  await fresh.goto(`${hub.url}/r/${party.code}#seat=${code}`)
  await fresh.getByRole('button', { name: 'Върни ми мястото' }).click()
  await expect(fresh.getByRole('button', { name: '7', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(guest.getByRole('heading', { name: 'Мястото ти вече е на друг телефон' })).toBeVisible()
  expect(fresh.url()).not.toContain(code)
})

test('someone comes late: any phone shows the QR code, and they are in from the next round', async () => {
  await start()
  await guest.getByRole('button', { name: 'Покани' }).click()
  await expect(guest.getByRole('dialog').getByRole('img', { name: new RegExp(party.code) })).toBeVisible()
  await guest.keyboard.press('Escape')
  await expect(guest.getByRole('dialog')).toHaveCount(0)
  const late = await party.phone(browsers[1]!, 'Pixel 7')
  await party.join(late, 'Жоро')
  await expect(late.getByText('Влизаш от следващия рунд')).toBeVisible()
  await pick(host, 9)
  await pick(guest, 4)
  await expect(late.getByText('Рунд 2 от 3')).toBeVisible({ timeout: 15_000 })
  await pick(late, 10)
  await expect(late.getByRole('button', { name: '10', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('the host seats an AI, and everyone sees what it is', async () => {
  await host.getByRole('button', { name: 'Меню' }).click()
  await host.getByRole('button', { name: 'Място за AI' }).click()
  const address = (await host.getByText(/\/mcp\//).textContent())!
  expect(address).toMatch(/^https:\/\/party\.example\.com\/mcp\//)
  const res = await host.request.post(hub.url + new URL(address).pathname, {
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'join', arguments: { name: 'Клод' } } },
  })
  expect(res.status()).toBe(200)
  await expect(guest.getByText('Клод')).toBeVisible()
  await expect(guest.getByRole('img', { name: 'AI' })).toBeVisible()
})

test("the bot's answer turns over in plain sight, also on a small phone", async () => {
  await guest.setViewportSize({ width: 320, height: 568 })
  const bots = spawn('bun', ['packages/cli/src/index.ts', 'bots', '--url', hub.url, '--room', party.code, '-n', '5'], { stdio: 'ignore' })
  try {
    await expect(host.getByText('7 души')).toBeVisible({ timeout: 10_000 })
    await host.getByRole('button', { name: /Кой е ботът/ }).click()
    await host.getByRole('button', { name: 'Започвай' }).click()
    for (const p of [host, guest]) await p.getByRole('button', { name: 'Пропусни' }).click()
    await host.locator('textarea').fill('нещо съвсем човешко', { timeout: 30_000 })
    await host.getByRole('button', { name: 'Изпрати' }).click()
    // After an @ only the names that fit are left, and a tap puts one in.
    await guest.locator('textarea').fill('питай @bot', { timeout: 30_000 })
    await expect(guest.getByRole('button', { name: /^@/ })).toHaveCount(5)
    await guest.getByRole('button', { name: '@Bot 2' }).click()
    await expect(guest.locator('textarea')).toHaveValue('питай @Bot 2 ')
    await guest.getByRole('button', { name: 'Изпрати' }).click()
    await expect(guest.locator('main p').filter({ hasText: /^питай @Bot 2$/ })).toBeVisible()
    for (const p of [host, guest]) {
      const free = p.locator('ul[lang] button:not([disabled])')
      await free.first().click({ timeout: 15_000 })
      await free.last().click()
    }
    // All of the card, not only its edge.
    await expect(guest.getByText(/^(Никой не|Един от вас|\d+ от вас) позна(ха)? бота$/)).toBeInViewport({ ratio: 1, timeout: 30_000 })
    // The next phase starts at the top again.
    await expect(guest.getByRole('heading', { name: 'Точки' })).toBeInViewport({ timeout: 15_000 })
    expect(await guest.evaluate(() => scrollY)).toBe(0)
  } finally {
    bots.kill()
  }
})

test('a guest wishes for a game, and the host sees whose wish it is', async () => {
  const card = (p: Page, name: RegExp) => p.getByRole('button', { name })
  await card(guest, /^Мафия/).click()
  await expect(host.getByRole('img', { name: 'Искат я: Мария' })).toBeVisible()
  await card(guest, /^Най-високото/).click()
  await expect(card(host, /^Най-високото/).getByRole('img', { name: 'Искат я: Мария' })).toBeVisible()
  await expect(host.getByRole('img', { name: 'Искат я: Мария' })).toHaveCount(1)

  // Again on the results, where the host picks it from the same list.
  await start()
  await host.getByRole('button', { name: 'Меню' }).click()
  await host.getByRole('button', { name: 'Прескочи' }).click()
  for (let i = 0; i < 12 && !(await guest.getByRole('heading', { name: 'Тази вечер' }).isVisible()); i++) {
    await host.getByRole('button', { name: 'Меню' }).click()
    await host.getByRole('button', { name: 'Прескочи' }).click()
    await host.waitForTimeout(150)
  }
  await card(guest, /^Мафия/).click()
  await card(host, /^Мафия.*/).filter({ has: host.getByRole('img', { name: 'Искат я: Мария' }) }).click()
  await expect(guest.getByText('Следва')).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Мафия' })).toBeVisible()
})

test('nothing scrolls sideways on a small phone', async () => {
  await start()
  for (const p of [host, guest]) {
    await p.setViewportSize({ width: 320, height: 568 })
    expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
})

test('the admin connects an AI model, and the key never comes back', async () => {
  const model = await new FakeModel([...Array.from({ length: 9 }, (_, i) => `other-${i}`), 'witty-7b'], 'sk-right').start()
  try {
    await host.goto(`${hub.url}/admin`)
    await host.getByRole('button', { name: 'Свържи модел' }).click()
    const sheet = host.getByRole('dialog')
    await sheet.getByLabel('Адрес').fill('https://openrouter.ai/api/v1')
    await expect(sheet.getByText('ще отиват при openrouter.ai')).toBeVisible()
    await sheet.getByLabel('Адрес').fill(model.url)
    await expect(sheet.getByText('остават в домашната ти мрежа')).toBeVisible()

    await sheet.getByLabel('Ключ').fill('sk-wrong')
    await sheet.getByRole('button', { name: 'Покажи моделите' }).click()
    await expect(sheet.getByRole('alert')).toHaveText('Ключът е грешен или липсва.')
    await sheet.getByLabel('Ключ').fill('sk-right')
    await sheet.getByRole('button', { name: 'Покажи моделите' }).click()
    await expect(sheet.getByText('Има още 4')).toBeVisible()
    await sheet.getByLabel('Модел', { exact: true }).fill('witty')
    await sheet.getByRole('button', { name: 'witty-7b' }).click()

    await sheet.getByRole('button', { name: 'Пробвай' }).click()
    await expect(sheet.getByText('Кой от вас говори на растенията си?')).toBeVisible()
    await sheet.getByRole('button', { name: 'Запази' }).click()
    await expect(host.getByRole('dialog')).toHaveCount(0)
    await expect(host.getByRole('switch', { name: 'AI модел' })).toHaveAttribute('aria-checked', 'true')

    // It stays after a restart, and the page only knows that there is a key.
    await hub.kill()
    await hub.start()
    await host.reload()
    await host.getByRole('button', { name: 'Промени' }).click()
    await expect(sheet.getByLabel('Ключ')).toHaveAttribute('placeholder', /Запазен е/)
    expect(await host.content()).not.toContain('sk-right')
    await sheet.getByRole('button', { name: 'Пробвай' }).click()
    await expect(sheet.getByText('Кой от вас говори на растенията си?')).toBeVisible()
    expect(model.keys.at(-1)).toBe('Bearer sk-right')

    await sheet.getByRole('button', { name: 'Махни модела' }).click()
    await sheet.getByRole('button', { name: 'Да го махна ли' }).click()
    await expect(host.getByRole('button', { name: 'Свържи модел' })).toBeVisible()
  } finally {
    model.stop()
  }
})
