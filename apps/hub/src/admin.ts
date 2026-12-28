import type { Store } from './store.ts'
import { hashKey, isKey, newKey, sameHash } from './secrets.ts'

const LINK = 'admin-link'
const MINUTE = 60_000

type Link = { hash: string; until: number }

/**
 * Who may run this server. The first one comes in with a link from the terminal,
 * the next ones with a link from an admin's screen. A link works once.
 */
export class Admins {
  private readonly store: Store
  constructor(store: Store) {
    this.store = store
  }

  is(device: string): boolean {
    return this.store.device(device)?.admin === true
  }

  any(): boolean {
    return this.store.devices().some((d) => d.admin)
  }

  /** A new link's secret. It replaces the last one. */
  newLink(now: number, minutes = 15): string {
    const key = newKey()
    this.store.setSetting(LINK, { hash: hashKey(key), until: now + minutes * MINUTE } satisfies Link)
    return key
  }

  /** Makes this device an admin when the secret is right, and uses the link up. */
  claim(device: string, key: string, now: number): boolean {
    const link = this.store.setting<Link | null>(LINK)
    if (!link || !isKey(key) || !sameHash(link.hash, hashKey(key))) return false
    if (now > link.until) return false
    this.store.setSetting(LINK, null)
    this.store.saveDevice({ hash: device, admin: true, name: null, avatar: null, createdAt: now, seenAt: now })
    return true
  }
}
