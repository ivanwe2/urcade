import { devices, type Browser, type BrowserContext, type Page } from '@playwright/test'

/** Phones in one room, for tests and screenshots. The first one runs the server and is the host. */
export class Party {
  readonly pages: Page[] = []
  readonly contexts: BrowserContext[] = []
  code = ''
  private readonly url: string

  constructor(url: string) {
    this.url = url
  }

  async phone(browser: Browser, kind: 'iPhone 13 Mini' | 'Pixel 7' | 'Desktop Chrome', locale = 'bg-BG'): Promise<Page> {
    const { defaultBrowserType: _, ...device } = devices[kind]!
    const context = await browser.newContext({ ...device, locale })
    const page = await context.newPage()
    this.contexts.push(context)
    this.pages.push(page)
    return page
  }

  async open(host: Page, adminLink: string, lang: 'bg' | 'en' = 'bg'): Promise<void> {
    await host.goto(adminLink)
    await host.getByRole('button', { name: lang === 'bg' ? 'Български' : 'English', exact: true }).last().click()
    await host.waitForURL(/\/r\/[A-Z]{5}$/)
    this.code = host.url().slice(-5)
  }

  async join(page: Page, name: string): Promise<void> {
    if (!page.url().includes(`/r/${this.code}`)) await page.goto(`${this.url}/r/${this.code}`)
    await page.locator('#name').fill(name)
    await page.locator('form button[type=submit]').click()
    // In the lobby the name shows up. In the middle of a game only the game is there.
    await page.locator('#name').waitFor({ state: 'detached' })
  }

  async close(): Promise<void> {
    for (const c of this.contexts) await c.close()
  }
}
