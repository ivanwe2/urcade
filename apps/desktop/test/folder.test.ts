import { describe, expect, test } from 'bun:test'
import { dataFolder, type System } from '../src/folder.ts'

const system = (platform: string, env: Record<string, string | undefined> = {}, home = '/home/ada'): System => ({ platform, env, home })

describe('dataFolder', () => {
  test('on Windows it uses LOCALAPPDATA when it is absolute', () => {
    expect(dataFolder(system('win32', { LOCALAPPDATA: 'C:\\Users\\ada\\AppData\\Local' }, 'C:\\Users\\ada'))).toBe(
      'C:\\Users\\ada\\AppData\\Local\\Urcade',
    )
  })

  test('on Windows it falls back to the home folder when LOCALAPPDATA is missing or relative', () => {
    expect(dataFolder(system('win32', {}, 'C:\\Users\\ada'))).toBe('C:\\Users\\ada\\AppData\\Local\\Urcade')
    expect(dataFolder(system('win32', { LOCALAPPDATA: 'AppData\\Local' }, 'C:\\Users\\ada'))).toBe(
      'C:\\Users\\ada\\AppData\\Local\\Urcade',
    )
  })

  test('on macOS it uses Application Support under the home folder', () => {
    expect(dataFolder(system('darwin', {}, '/Users/ada'))).toBe('/Users/ada/Library/Application Support/Urcade')
  })

  test('elsewhere it uses XDG_DATA_HOME when it is absolute', () => {
    expect(dataFolder(system('linux', { XDG_DATA_HOME: '/data' }))).toBe('/data/urcade')
  })

  test('elsewhere it falls back to .local/share when XDG_DATA_HOME is missing or relative', () => {
    expect(dataFolder(system('linux'))).toBe('/home/ada/.local/share/urcade')
    expect(dataFolder(system('freebsd', { XDG_DATA_HOME: 'data' }))).toBe('/home/ada/.local/share/urcade')
  })
})
