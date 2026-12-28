import type { GameText } from '@urcade/ui'

export const text: GameText = {
  name: { en: 'Highest', bg: 'Най-високото' },
  about: { en: 'Pick the highest number that nobody else picks', bg: 'Избери най-високото число, което никой друг не избира' },
  rules: {
    en: ['Secretly pick a number from 1 to 10.', 'The highest one that nobody else picked gets a point.', '3 rounds.'],
    bg: ['Избери тайно число от 1 до 10.', 'Точка взима най-високото, което никой друг не е избрал.', '3 рунда.'],
  },
  reasons: { highest: { en: 'highest number', bg: 'най-високо число' } },
  awards: {},
}
