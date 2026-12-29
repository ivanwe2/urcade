import { describe, expect, test } from 'bun:test'
import { browserCommand, openBrowser } from '../src/browser.ts'

const url = 'https://example.com/room?x=1&y=2'

describe('browserCommand', () => {
  test('on Windows it uses rundll32', () => {
    expect(browserCommand('win32', {}, url)).toEqual(['rundll32', 'url.dll,FileProtocolHandler', url])
  })

  test('on macOS it uses open', () => {
    expect(browserCommand('darwin', {}, url)).toEqual(['open', url])
  })

  test('elsewhere it uses xdg-open when a screen is set', () => {
    expect(browserCommand('linux', { DISPLAY: ':0' }, url)).toEqual(['xdg-open', url])
    expect(browserCommand('linux', { WAYLAND_DISPLAY: 'wayland-1' }, url)).toEqual(['xdg-open', url])
  })

  test('elsewhere it has no command without a screen', () => {
    expect(browserCommand('linux', {}, url)).toBeNull()
    expect(browserCommand('linux', { DISPLAY: '' }, url)).toBeNull()
  })

  test('it throws for a url that is not http or https', () => {
    expect(() => browserCommand('darwin', {}, 'ftp://example.com')).toThrow()
    expect(() => browserCommand('darwin', {}, 'example.com')).toThrow()
  })

  test('it throws for a url with a character we do not allow', () => {
    expect(() => browserCommand('darwin', {}, 'https://example.com/a b')).toThrow()
    expect(() => browserCommand('darwin', {}, 'https://example.com/$(rm)')).toThrow()
    expect(() => browserCommand('darwin', {}, 'https://example.com/a;b')).toThrow()
  })
})

describe('openBrowser', () => {
  const spawnWith = (code: number, calls: string[][] = []) => (cmd: string[]) => {
    calls.push(cmd)
    return { exited: Promise.resolve(code) }
  }

  test('it says true when the command ends with code 0', async () => {
    const calls: string[][] = []
    expect(await openBrowser(url, { platform: 'darwin', spawn: spawnWith(0, calls) })).toBe(true)
    expect(calls).toEqual([['open', url]])
  })

  test('it says false when the command ends with another code', async () => {
    expect(await openBrowser(url, { platform: 'darwin', spawn: spawnWith(1) })).toBe(false)
  })

  test('it says true when the command is still running after 3 seconds', async () => {
    const spawn = () => ({ exited: new Promise<number>(() => {}) })
    expect(await openBrowser(url, { platform: 'darwin', spawn })).toBe(true)
  })

  test('it says false when there is no command', async () => {
    expect(await openBrowser(url, { platform: 'linux', env: {}, spawn: spawnWith(0) })).toBe(false)
  })

  test('it says false when starting the command throws', async () => {
    const spawn = () => {
      throw new Error('not installed')
    }
    expect(await openBrowser(url, { platform: 'darwin', spawn })).toBe(false)
  })

  test('it says false for a bad url and never throws', async () => {
    expect(await openBrowser('ftp://example.com', { platform: 'darwin', spawn: spawnWith(0) })).toBe(false)
  })
})
