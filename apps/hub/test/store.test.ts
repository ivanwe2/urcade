import { afterEach, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Database } from 'bun:sqlite'
import { createRoom, type Room } from '../../../packages/engine/src/room.ts'
import { seedFrom } from '../../../packages/sdk/src/random.ts'
import { Store, type Device } from '../src/store.ts'

const dirs: string[] = []
const stores: Store[] = []

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'urcade-store-'))
  dirs.push(dir)
  return dir
}

function open(path: string): Store {
  const store = new Store(path)
  stores.push(store)
  return store
}

function room(code: string, name?: string): Room {
  const r = createRoom({ code, lang: 'en', seed: seedFrom(1), now: 1_000_000 })
  if (name !== undefined) {
    r.seats.push({
      id: 'p1',
      name,
      avatar: 'fox',
      device: 'dev1',
      connected: true,
      awaySince: null,
      gone: false,
      watching: false,
      mayHost: false,
        agent: false,
      recent: [],
    })
  }
  return r
}

afterEach(() => {
  for (const store of stores.splice(0)) store.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

test('what is saved reads back equal after close and reopen', () => {
  const path = join(tempDir(), 'hub.db')
  const store = open(path)
  const r = room('ABCDE', 'ZebraUniqueName')
  store.saveRoom(r)
  const device: Device = { hash: 'hash1', admin: true, name: 'ZebraUniqueName', avatar: 'fox', createdAt: 10, seenAt: 20 }
  store.saveDevice(device)
  store.setSetting('theme', { dark: true, level: 2 })
  store.setSetting('count', 42)
  store.setSetting('label', 'hello')
  store.setSetting('flag', false)
  store.touch(1_700_000_000_000)
  store.close()

  const again = open(path)
  expect(again.rooms()).toEqual([r])
  expect(again.device('hash1')).toEqual(device)
  expect(again.devices()).toEqual([device])
  expect(again.setting<{ dark: boolean; level: number }>('theme')).toEqual({ dark: true, level: 2 })
  expect(again.setting<number>('count')).toBe(42)
  expect(again.setting<string>('label')).toBe('hello')
  expect(again.setting<boolean>('flag')).toBe(false)
  expect(again.aliveAt()).toBe(1_700_000_000_000)
})

test('saving a room twice keeps one, with the latest', () => {
  const store = open(':memory:')
  store.saveRoom(room('ABCDE'))
  const updated = room('ABCDE', 'SecondName')
  store.saveRoom(updated)
  expect(store.rooms()).toEqual([updated])
})

test('a deleted room is gone and its text is in none of the store files', () => {
  const dir = tempDir()
  const path = join(dir, 'hub.db')
  const store = open(path)
  store.saveRoom(room('ABCDE', 'ZebraUniqueName'))
  store.saveRoom(room('FGHIJ', 'OtherName'))
  store.deleteRoom('ABCDE')
  expect(store.rooms().map((r) => r.code)).toEqual(['FGHIJ'])
  const text = () => readdirSync(dir).map((f) => readFileSync(join(dir, f), 'latin1')).join('')
  // At once, not only when the hub stops.
  expect(text()).not.toContain('ZebraUniqueName')
  store.close()
  expect(text()).not.toContain('ZebraUniqueName')
  expect(text()).toContain('OtherName')
})

test('a broken row is skipped and stays in the file', () => {
  const path = join(tempDir(), 'hub.db')
  const store = open(path)
  store.saveRoom(room('GOOD1'))
  store.close()

  const db = new Database(path)
  db.prepare('INSERT INTO rooms (code, data) VALUES (?, ?)').run('BROKEN', '{not json')
  db.prepare('INSERT INTO rooms (code, data) VALUES (?, ?)').run('WRONGV', JSON.stringify({ ...room('WRONGV'), v: 2 }))
  db.close()

  const again = open(path)
  expect(again.rooms().map((r) => r.code)).toEqual(['GOOD1'])

  const check = new Database(path)
  const rows = check.prepare('SELECT code FROM rooms ORDER BY code').all() as { code: string }[]
  check.close()
  expect(rows.map((r) => r.code)).toEqual(['BROKEN', 'GOOD1', 'WRONGV'])
})

test('opening a file with a higher version throws naming both versions', () => {
  const path = join(tempDir(), 'hub.db')
  const store = open(path)
  store.close()

  const db = new Database(path)
  db.exec('PRAGMA user_version = 99')
  db.close()

  expect(() => new Store(path)).toThrow(/99/)
  expect(() => new Store(path)).toThrow(/1/)
})

test('devices: save, read, replace, list, delete', () => {
  const store = open(':memory:')
  expect(store.device('missing')).toBeNull()
  expect(store.devices()).toEqual([])

  const a: Device = { hash: 'a', admin: false, name: null, avatar: null, createdAt: 1, seenAt: 2 }
  const b: Device = { hash: 'b', admin: true, name: 'Bee', avatar: 'owl', createdAt: 3, seenAt: 4 }
  store.saveDevice(a)
  store.saveDevice(b)
  expect(store.device('a')).toEqual(a)
  expect(store.devices()).toEqual([a, b])

  const a2: Device = { ...a, name: 'Ay', seenAt: 99 }
  store.saveDevice(a2)
  expect(store.device('a')).toEqual(a2)
  expect(store.devices()).toHaveLength(2)

  store.deleteDevice('a')
  expect(store.device('a')).toBeNull()
  expect(store.devices()).toEqual([b])
})

test('settings: missing is null, any JSON value round-trips, overwrite wins', () => {
  const store = open(':memory:')
  expect(store.setting('nope')).toBeNull()
  store.setSetting('list', [1, 'two', null, true])
  expect(store.setting('list')).toEqual([1, 'two', null, true])
  store.setSetting('list', [])
  expect(store.setting('list')).toEqual([])
  store.setSetting('nothing', null)
  expect(store.setting('nothing')).toBeNull()
})

test('touch and aliveAt', () => {
  const store = open(':memory:')
  expect(store.aliveAt()).toBeNull()
  store.touch(123)
  expect(store.aliveAt()).toBe(123)
  store.touch(456)
  expect(store.aliveAt()).toBe(456)
})

test('what a game has used: oldest first, used again is newest, and it stays', () => {
  const path = join(tempDir(), 'hub.db')
  const store = open(path)
  expect(store.used('quiz')).toEqual([])
  store.use('quiz', ['a', 'b', 'c'])
  store.use('whobot', ['a'])
  store.use('quiz', ['a', 'd'])
  expect(store.used('quiz')).toEqual(['b', 'c', 'a', 'd'])
  expect(store.used('whobot')).toEqual(['a'])
  store.close()
  expect(open(path).used('quiz')).toEqual(['b', 'c', 'a', 'd'])
})
