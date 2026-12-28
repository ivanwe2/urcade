export const MAX_NAME = 14

/** A name as it's shown, or null when it can't be one. */
export function cleanName(raw: string): string | null {
  const name = raw
    .normalize('NFC')
    .replace(/\p{C}/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
  if ([...name].length > MAX_NAME || !/[\p{L}\p{N}]/u.test(name)) return null
  // Stacked accents can cover the rest of the screen.
  if (/\p{M}{3,}/u.test(name)) return null
  return name
}

const looksLike: Record<string, string> = {
  а: 'a', в: 'b', е: 'e', ё: 'e', з: '3', і: 'i', ј: 'j', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', ѕ: 's', т: 't', у: 'y', х: 'x', ь: 'b',
  '0': 'o', '1': 'i', l: 'i', '|': 'i', '!': 'i', '5': 's', '6': 'b',
}

/** Two names that look the same have the same key, whatever alphabet they're written in. */
export function nameKey(name: string): string {
  return [...name.normalize('NFKD').toLowerCase()]
    .filter((c) => /[\p{L}\p{N}|!]/u.test(c))
    .map((c) => looksLike[c] ?? c)
    .join('')
}
