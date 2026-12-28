import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

/** Only this ever reaches the disk or a room. The key itself stays in the phone's cookie. */
export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/** 256 bits, for a device or an admin link. */
export function newKey(): string {
  return randomBytes(32).toString('base64url')
}

export function isKey(value: string | undefined): value is string {
  return value !== undefined && /^[A-Za-z0-9_-]{43}$/.test(value)
}

/** Letters that are hard to mix up when somebody reads them out loud. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'

export function newCode(length: number): string {
  return Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('')
}

/** What a person typed, as a code. */
export function cleanCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z]/g, '')
}

export function sameHash(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

/** `__Host-` makes browsers insist on HTTPS and on this exact host. Plain HTTP at home can't have it. */
const NAMES = { https: '__Host-urcade', http: 'urcade' }

export function readCookie(header: string | null, https: boolean): string | undefined {
  const name = https ? NAMES.https : NAMES.http
  for (const part of (header ?? '').split(';')) {
    const [key, value] = part.trim().split('=', 2)
    if (key === name && isKey(value)) return value
  }
  return undefined
}

export function writeCookie(key: string, https: boolean): string {
  const year = 365 * 24 * 60 * 60
  const base = `${https ? NAMES.https : NAMES.http}=${key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${year}`
  return https ? `${base}; Secure` : base
}
