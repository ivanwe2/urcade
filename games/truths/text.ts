import type { GameText } from '@urcade/ui'
import type { Lang } from '@urcade/sdk'

/** What the lobby, the scoreboard and the results say about this game. */
export const text: GameText = {
  name: { en: "Two Truths and a Lie", bg: "Две истини и една лъжа" },
  about: { en: 'Write the best answer', bg: 'Напиши най-добрия отговор' },
  rules: {
    en: ['Everyone answers the same question.', 'Then you vote for the best answer. Not your own.', 'A point for every vote.'],
    bg: ['Всички отговарят на един и същ въпрос.', 'После гласувате за най-добрия отговор. Не за своя.', 'По точка за всеки глас.'],
  },
  reasons: { vote: { en: 'votes', bg: 'гласове' } },
  awards: {},
  refused: {
    empty: { en: 'Write something first.', bg: 'Първо напиши нещо.' },
    'your-own': { en: "That's your own.", bg: 'Това е твоят отговор.' },
    'no-such-answer': { en: 'Try again.', bg: 'Опитай пак.' },
  },
}

/** Questions are content, so they follow the room's language. */
export const questions: Record<Lang, readonly string[]> = {
  en: ['What should never be in a fridge?', 'What do pets say about us?', 'What is the worst gift?', 'What does the lift in your building think?'],
  bg: ['Какво никога не бива да има в хладилника?', 'Какво си говорят домашните любимци за нас?', 'Кой е най-лошият подарък?', 'Какво си мисли асансьорът във вашия вход?'],
}

/** Labels and buttons follow the language of each phone. */
export const words = {
  en: {
    round: (a: number, b: number) => `Round ${a} of ${b}`,
    yourAnswer: 'Your answer',
    send: 'Send',
    sent: 'Got it',
    vote: 'Which one is the best?',
    yours: 'yours',
    waiting: 'Still waiting for',
    votes: (n: number) => (n === 1 ? '1 vote' : `${n} votes`),
    nothing: 'Too few answers this time.',
  },
  bg: {
    round: (a: number, b: number) => `Рунд ${a} от ${b}`,
    yourAnswer: 'Твоят отговор',
    send: 'Изпрати',
    sent: 'Готово',
    vote: 'Кой е най-добрият?',
    yours: 'твоят',
    waiting: 'Чакаме още',
    votes: (n: number) => (n === 1 ? '1 глас' : `${n} гласа`),
    nothing: 'Този път имаше твърде малко отговори.',
  },
} satisfies Record<Lang, unknown>
