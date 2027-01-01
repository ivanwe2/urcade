import { Database } from 'bun:sqlite'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type Running = { port: number; version: string }

/** Held for as long as this program runs. The system lets go of it when we're gone, however that happened. */
export type Lock = { tell(running: Running): void; release(): void }

/** The locks we hold. Without this the garbage collector closes one that nobody refers to, and a second Urcade starts. */
const held = new Set<Database>()

/** null when Urcade is already running with this folder. Two of them would write over each other's rooms. */
export function onlyOne(folder: string): Lock | null {
  const db = new Database(join(folder, 'running.lock'), { create: true })
  const file = join(folder, 'running.json')
  try {
    db.exec('PRAGMA busy_timeout = 0')
    db.exec('BEGIN EXCLUSIVE')
  } catch (e) {
    db.close()
    if ((e as { code?: string }).code?.startsWith('SQLITE_BUSY')) return null
    throw e
  }
  held.add(db)
  rmSync(file, { force: true }) // from one that ended without a goodbye
  return {
    tell: (running) => writeFileSync(file, JSON.stringify(running), { mode: 0o600 }),
    release() {
      rmSync(file, { force: true })
      db.close()
      held.delete(db)
    },
  }
}

/** Where the one that's running can be reached. It may have started a moment ago and not know yet. */
export async function whereItRuns(folder: string, waitMs = 5000): Promise<Running | null> {
  for (const end = Date.now() + waitMs; ; await Bun.sleep(100)) {
    try {
      const { port, version } = JSON.parse(readFileSync(join(folder, 'running.json'), 'utf8')) as Running
      if (Number.isInteger(port)) return { port, version }
    } catch {
      // not yet
    }
    if (Date.now() > end) return null
  }
}
