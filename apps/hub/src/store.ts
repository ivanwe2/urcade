import { Database, type Statement } from 'bun:sqlite'
import type { Room } from '@urcade/engine'

export type Device = {
  hash: string
  admin: boolean
  name: string | null
  avatar: string | null
  createdAt: number
  seenAt: number
}

const VERSION = 1

export class Store {
  private readonly db: Database
  private closed = false
  private readonly insertRoom: Statement
  private readonly allRooms: Statement
  private readonly deleteRoomStmt: Statement
  private readonly getDevice: Statement
  private readonly insertDevice: Statement
  private readonly allDevices: Statement
  private readonly deleteDeviceStmt: Statement
  private readonly getSetting: Statement
  private readonly insertSetting: Statement
  private readonly setAlive: Statement
  private readonly getAlive: Statement
  private readonly getUsed: Statement
  private readonly insertUsed: Statement

  constructor(path: string) {
    this.db = new Database(path, { create: true })
    // `admin-link` opens the same file for a moment. Wait for it instead of failing.
    this.db.exec('PRAGMA busy_timeout = 2000')

    const version = this.db.query<{ user_version: number }, []>('PRAGMA user_version').get()!.user_version
    if (version > VERSION) {
      this.db.close()
      throw new Error(`store schema version ${version} is newer than this hub supports (${VERSION})`)
    }

    // Only now: these change the file, and a newer one isn't ours to touch.
    // WAL so a reader never blocks a writer; NORMAL is enough with WAL.
    this.db.exec('PRAGMA journal_mode = WAL')
    this.db.exec('PRAGMA synchronous = NORMAL')
    // Deleted text must not linger in free pages.
    this.db.exec('PRAGMA secure_delete = ON')

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS devices (
        hash TEXT PRIMARY KEY,
        admin INTEGER NOT NULL,
        name TEXT,
        avatar TEXT,
        created_at INTEGER NOT NULL,
        seen_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS used (
        game TEXT NOT NULL,
        id TEXT NOT NULL,
        PRIMARY KEY (game, id)
      );
    `)
    if (version < VERSION) this.db.exec(`PRAGMA user_version = ${VERSION}`)

    this.insertRoom = this.db.prepare('INSERT OR REPLACE INTO rooms (code, data) VALUES (?, ?)')
    this.allRooms = this.db.prepare('SELECT data FROM rooms')
    this.deleteRoomStmt = this.db.prepare('DELETE FROM rooms WHERE code = ?')
    this.getDevice = this.db.prepare('SELECT hash, admin, name, avatar, created_at, seen_at FROM devices WHERE hash = ?')
    this.insertDevice = this.db.prepare(
      'INSERT OR REPLACE INTO devices (hash, admin, name, avatar, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    this.allDevices = this.db.prepare('SELECT hash, admin, name, avatar, created_at, seen_at FROM devices')
    this.deleteDeviceStmt = this.db.prepare('DELETE FROM devices WHERE hash = ?')
    this.getSetting = this.db.prepare('SELECT value FROM settings WHERE key = ?')
    this.insertSetting = this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    this.setAlive = this.db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
    this.getAlive = this.db.prepare('SELECT value FROM meta WHERE key = ?')
    // Replacing a row gives it a new, higher rowid. So the order is the order of use, and no times are kept.
    this.getUsed = this.db.prepare('SELECT id FROM used WHERE game = ? ORDER BY rowid')
    this.insertUsed = this.db.prepare('INSERT OR REPLACE INTO used (game, id) VALUES (?, ?)')
  }

  saveRoom(room: Room): void {
    this.insertRoom.run(room.code, JSON.stringify(room))
  }

  rooms(): Room[] {
    const out: Room[] = []
    for (const row of this.allRooms.all() as { data: string }[]) {
      try {
        const parsed = JSON.parse(row.data) as Room
        // A row from a newer schema is not ours to read; leave it in place.
        if (parsed?.v !== 1) continue
        out.push(parsed)
      } catch {
        // Broken JSON: skip it, but keep the row for a later fix.
      }
    }
    return out
  }

  deleteRoom(code: string): void {
    this.deleteRoomStmt.run(code)
    // The side file still holds every earlier version of the room, names and answers included.
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }

  device(hash: string): Device | null {
    const row = this.getDevice.get(hash) as
      | { hash: string; admin: number; name: string | null; avatar: string | null; created_at: number; seen_at: number }
      | null
    return row ? toDevice(row) : null
  }

  saveDevice(device: Device): void {
    this.insertDevice.run(device.hash, device.admin ? 1 : 0, device.name, device.avatar, device.createdAt, device.seenAt)
  }

  devices(): Device[] {
    return (this.allDevices.all() as Row[]).map(toDevice)
  }

  deleteDevice(hash: string): void {
    this.deleteDeviceStmt.run(hash)
  }

  setting<T>(key: string): T | null {
    const row = this.getSetting.get(key) as { value: string } | null
    if (!row) return null
    return JSON.parse(row.value) as T
  }

  setSetting(key: string, value: unknown): void {
    this.insertSetting.run(key, JSON.stringify(value))
    // The old value can be a secret. It mustn't stay behind in the side file.
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }

  touch(now: number): void {
    this.setAlive.run('alive_at', now)
  }

  aliveAt(): number | null {
    const row = this.getAlive.get('alive_at') as { value: number } | null
    return row ? row.value : null
  }

  /** What a game has used in any room, such as its questions. Oldest first. */
  used(game: string): string[] {
    return (this.getUsed.all(game) as { id: string }[]).map((row) => row.id)
  }

  use(game: string, ids: readonly string[]): void {
    this.db.transaction(() => {
      for (const id of ids) this.insertUsed.run(game, id)
    })()
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    // Fold the WAL back into the main file and truncate it, so deleted
    // text does not stay behind in old WAL frames.
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    this.db.close()
  }
}

type Row = {
  hash: string
  admin: number
  name: string | null
  avatar: string | null
  created_at: number
  seen_at: number
}

function toDevice(row: Row): Device {
  return {
    hash: row.hash,
    admin: row.admin !== 0,
    name: row.name,
    avatar: row.avatar,
    createdAt: row.created_at,
    seenAt: row.seen_at,
  }
}
