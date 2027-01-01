/**
 * Makes every answer look the same, whoever wrote it: phones and models leave different traces,
 * such as a capital at the start, a full stop at the end, or curly quotes.
 */
export function plain(text: string): string {
  let s = text
    .normalize('NFC')
    .replace(/\p{C}/gu, ' ')
    .replace(/[“”„«»″]/g, '"')
    .replace(/[‘’‚′]/g, "'")
    .replace(/\s*[—–]\s*/g, ' - ')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
  const quoted = /^"([^"]*)"$/.exec(s)
  if (quoted) s = quoted[1]!.trim()
  if (/[^.]\.$/.test(s)) s = s.slice(0, -1)
  // "Аз" becomes "аз", but "NASA" stays.
  const [first = '', second = ''] = s
  if (first !== first.toLowerCase() && second === second.toLowerCase()) s = first.toLowerCase() + s.slice(first.length)
  return s
}

/** The same for two texts that a reader would call the same. */
export function key(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

const aboutItself = /изкуствен интелект|езиков модел|като (бот|ии)(?!\p{L})|language model|as an ai\b|\bi( am|'?m) an? (ai|bot|machine)\b|artificial intelligence|аз съм (бот|машина|ии)(?!\p{L})/iu

const literally = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Makes every player's name a tag, "@Ivan", however it was typed. A friend writes "ivan" and a model
 * "Ivan", and that alone would give the bot away.
 */
export function tagged(text: string, names: readonly string[]): string {
  // The longest first, or "Ана Мария" would be taken for "Ана".
  const all = names.filter((n) => n !== '').sort((a, b) => b.length - a.length)
  if (all.length === 0) return text
  // Very short names are often words as well, so those need the @.
  const clear = all.filter((n) => [...n].length >= 3)
  const end = '(?![\\p{L}\\p{N}])'
  const ways = [`@(?:${all.map(literally).join('|')})${end}`, ...(clear.length ? [`(?<![\\p{L}\\p{N}@])(?:${clear.map(literally).join('|')})${end}`] : [])]
  const spelled = new Map(all.map((n) => [n.toLowerCase(), n]))
  return text.replace(new RegExp(ways.join('|'), 'giu'), (found) => {
    const name = spelled.get(found.replace(/^@/, '').toLowerCase())
    return name ? `@${name}` : found
  })
}

/** For what the host says out loud. */
export function untagged(text: string, names: readonly string[]): string {
  return names.reduce((s, n) => (n === '' ? s : s.replaceAll(`@${n}`, n)), text)
}

/** Talks to one of these people, as in "Ivan, what's your excuse?". Nobody else could answer that. */
export function speaksTo(text: string, names: readonly string[]): boolean {
  const said = text.toLowerCase().replaceAll('@', '').trim()
  return names.some((n) => {
    const name = n.toLowerCase().trim()
    if (name === '') return false
    return [',', ':', ' -', ' –', ' —'].some((after) => said.startsWith(name + after)) || said.replace(/[?!.…\s]+$/, '').endsWith(`, ${name}`)
  })
}

export function givesItselfAway(text: string): boolean {
  return aboutItself.test(text)
}
