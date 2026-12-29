import type { Lang } from './game.ts'

/** Mostly written in the alphabet of the room's language. For replies of the model, which slips into English. */
export function inLanguage(text: string, lang: Lang): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  const right = text.match(lang === 'bg' ? /\p{Script=Cyrillic}/gu : /\p{Script=Latin}/gu)?.length ?? 0
  return letters > 0 && right / letters > 0.6
}
