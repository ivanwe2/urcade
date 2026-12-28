import type { Lang } from '@urcade/sdk'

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

/** Mostly written in the alphabet of the room's language. */
export function inLanguage(text: string, lang: Lang): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  const right = text.match(lang === 'bg' ? /\p{Script=Cyrillic}/gu : /\p{Script=Latin}/gu)?.length ?? 0
  return letters > 0 && right / letters > 0.6
}

const aboutItself = /изкуствен интелект|езиков модел|като (бот|ии)(?!\p{L})|language model|as an ai\b|\bi( am|'?m) an? (ai|bot|machine)\b|artificial intelligence|аз съм (бот|машина|ии)(?!\p{L})/iu

export function givesItselfAway(text: string): boolean {
  return aboutItself.test(text)
}
