import type { Ctx, Lang } from '@urcade/sdk'

/** Written lines, for when the AI model is off or late. */
export type Situation = {
  last: boolean
  points: readonly number[]
  team: (team: number) => string
  /** Who knew an answer that their team didn't give. */
  unheard: readonly string[]
  said: readonly string[]
}

type Lines = {
  unheard: readonly ((name: string) => string)[]
  tied: readonly string[]
  ahead: readonly ((team: string, by: number) => string)[]
  low: readonly string[]
  plain: readonly string[]
  /** At the end. */
  winner: readonly ((team: string) => string)[]
  shared: readonly string[]
}

const lines: Record<Lang, Lines> = {
  bg: {
    unheard: [
      (n) => `За протокола: ${n} каза верния отговор. Отборът предпочете своя.`,
      (n) => `${n}, в следващия кръг говори по-силно. Или си смени отбора.`,
      (n) => `Някой тук знаеше и никой не го послуша. ${n}, съчувствам ти.`,
    ],
    tied: ['Равенство. Значи или всички сте умни, или никой.', 'Равни сте. Някой трябва да започне да се старае.'],
    ahead: [
      (t, by) => `${t} водят с ${by}. Останалите още ли четат въпроса?`,
      (t, by) => `${t} имат ${by} точки преднина. Време е някой да ги ядоса.`,
    ],
    low: ['С толкова точки не се хвалете пред никого.', 'Въпросите не бяха чак толкова трудни. Проверих.'],
    plain: [
      'Чух ви как спорите. Уверено и грешно е най-хубавата комбинация.',
      'Дотук добре. За някои.',
      'Напомням, че телефонът показва въпроса, а не отговора. Мислете.',
      'Който знае, да говори. Който не знае, също, но по-тихо.',
      'Капитаните се сменят. Предишните да не се сърдят, имаше защо.',
    ],
    winner: [
      (t) => `${t} печелят. Останалите участваха, което също е нещо.`,
      (t) => `Тази вечер умните са в един отбор: ${t}. Наздраве!`,
      (t) => `${t} взимат всичко. Реваншът е въпрос на гордост.`,
    ],
    shared: ['Завършвате наравно. Най-неудобният възможен край, поздравления!', 'Наравно. Тоест утре всеки ще разказва, че е спечелил.'],
  },
  en: {
    unheard: [
      (n) => `For the record: ${n} had the right answer. The team preferred its own.`,
      (n) => `${n}, speak louder in the next stage. Or change teams.`,
      (n) => `Somebody here knew it and nobody listened. ${n}, I feel for you.`,
    ],
    tied: ['A tie. So either all of you are clever, or nobody is.', "You're level. Somebody should start trying."],
    ahead: [
      (t, by) => `${t} are ahead by ${by}. Are the others still reading the question?`,
      (t, by) => `${t} lead by ${by} points. Time for somebody to annoy them.`,
    ],
    low: ["I wouldn't tell anyone about these points.", "The questions weren't that hard. I checked."],
    plain: [
      'I heard you argue. Confident and wrong is the best combination.',
      'So far, so good. For some of you.',
      'A reminder: the phone shows the question, not the answer. Think.',
      "If you know it, speak. If you don't, speak too, but quietly.",
      'New captains now. The old ones know why.',
    ],
    winner: [
      (t) => `${t} win. The others took part, which is something too.`,
      (t) => `Tonight all the clever ones are in one team: ${t}. Cheers!`,
      (t) => `${t} take it all. The rematch is a matter of pride.`,
    ],
    shared: ['You finish level. The most awkward end there is, congratulations!', 'A draw. So tomorrow everybody will say they won.'],
  },
}

export function lineFor(ctx: Pick<Ctx, 'random' | 'lang'>, s: Situation): string {
  const l = lines[ctx.lang]
  const [first = 0, second = 0] = [...s.points].sort((a, b) => b - a)
  const best = s.team(s.points.indexOf(first))
  const fits: string[] = []
  if (s.last) fits.push(...(first === second ? l.shared : l.winner.map((line) => line(best))))
  else {
    if (s.unheard.length > 0) fits.push(...l.unheard.map((line) => line(ctx.random.pick(s.unheard))))
    if (first <= 2) fits.push(...l.low)
    else if (first === second) fits.push(...l.tied)
    else if (first - second >= 5) fits.push(...l.ahead.map((line) => line(best, first - second)))
  }
  const fresh = fits.filter((line) => !s.said.includes(line))
  return ctx.random.pick(fresh.length > 0 ? fresh : l.plain.filter((line) => !s.said.includes(line)))
}
