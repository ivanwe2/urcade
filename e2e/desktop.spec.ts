import { chromium, expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The program people download, in the browser of the computer it runs on. The tunnel is a made-up one whose
// address never works.

test('no code to scan until phones can use it, and the Wi-Fi as the quick way in', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'urcade-desktop-'))
  const tunnel = join(dir, 'cloudflared')
  writeFileSync(tunnel, `#!/bin/sh\nexec bun '${join(import.meta.dirname, '../apps/desktop/test/fake-tunnel.ts')}' works "$@"\n`)
  chmodSync(tunnel, 0o755)
  const program = spawn('bun', ['apps/desktop/src/main.ts', '--no-browser'], {
    env: { ...process.env, DATA_DIR: join(dir, 'data'), CLOUDFLARED: tunnel },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const browser = await chromium.launch()
  try {
    let out = ''
    program.stdout.on('data', (d) => (out += d))
    await expect.poll(() => out).toMatch(/admin#\S+/)
    const page = await (await browser.newContext({ locale: 'en-GB' })).newPage()
    await page.goto(/http:\S+\/admin#\S+/.exec(out)![0])
    await expect(page.getByText('An address for phones is on its way')).toBeVisible()
    await page.getByRole('button', { name: 'English', exact: true }).last().click()
    await page.getByRole('textbox').fill('Ada')
    await page.getByRole('button', { name: "I'm in" }).click()
    await expect(page.getByText('The code appears here by itself')).toBeVisible()
    await expect(page.getByRole('img', { name: /Scan to join/ })).toHaveCount(0)

    await page.goto(new URL('/admin', page.url()).href)
    await page.getByRole('button', { name: 'Only this Wi-Fi' }).click()
    await expect(page.getByRole('button', { name: 'Only this Wi-Fi' })).toHaveAttribute('aria-pressed', 'true')
    const address = await page.getByText(/^http:\/\/[\d.]+:\d+$/).textContent()
    await page.getByRole('button', { name: 'Go in' }).click()
    await expect(page.getByRole('img', { name: new RegExp(`Scan to join: ${address}/r/`) })).toBeVisible()
    // Another device on the Wi-Fi gets in there, but the switch isn't for it.
    const other = await (await browser.newContext({ locale: 'en-GB' })).newPage()
    await other.goto(`${address}/r/${page.url().split('/').pop()}`)
    await expect(other.getByText('Your name')).toBeVisible()
  } finally {
    await browser.close()
    const gone = new Promise((r) => program.once('exit', r))
    program.kill()
    await gone
    rmSync(dir, { recursive: true, force: true })
  }
})
