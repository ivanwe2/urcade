import type { GameText } from '@urcade/ui'
import type { Lang } from '@urcade/sdk'

/** What the lobby, the scoreboard and the results say about this game. */
export const text: GameText = {
  name: { en: 'Two Truths and a Lie', bg: 'Две истини и една лъжа' },
  about: { en: 'Everybody lies once. Find out where', bg: 'Всеки лъже по веднъж. Познай къде' },
  rules: {
    en: [
      'Everyone writes two truths and a lie about themselves.',
      'Then, one person at a time, the others look for the lie.',
      'Finding it: 2 points. Everyone you fool: 1 point for you.',
    ],
    bg: [
      'Всеки пише две истини и една лъжа за себе си.',
      'После, човек по човек, останалите търсят лъжата.',
      'Позна ли я, взимаш 2 точки. За всеки, който ти се хване: 1.',
    ],
  },
  reasons: {
    found: { en: 'found the lie', bg: 'позна лъжата' },
    fooled: { en: 'fooled someone', bg: 'заблуди някого' },
  },
  awards: {
    liar: { en: 'Best liar', bg: 'Най-добър лъжец' },
    detective: { en: 'Best detective', bg: 'Най-добър детектив' },
  },
  refused: {
    empty: { en: 'Write all three first.', bg: 'Първо напиши и трите.' },
    'same-twice': { en: 'All three have to be different.', bg: 'И трите трябва да са различни.' },
    'your-own': { en: "That's your own round. Defend yourself out loud.", bg: 'Сега е твой ред да се защитаваш.' },
    'no-such-answer': { en: 'Try again.', bg: 'Опитай пак.' },
  },
}

/** Labels and buttons follow the language of each phone. */
export const words = {
  en: {
    round: (a: number, b: number) => `Round ${a} of ${b}`,
    writeTitle: 'Write two truths and a lie about yourself',
    truthOne: 'Truth one',
    truthTwo: 'Truth two',
    lie: 'The lie',
    truthOneExample: 'for example: I once lived in a lighthouse',
    truthTwoExample: 'something true that nobody would believe',
    lieExample: 'something false that everybody would believe',
    send: 'Send',
    sent: 'Got it',
    waiting: 'Still waiting for',
    defend: 'Defend yourself out loud!',
    defendHint: 'Everyone sees these three. Swear that all of them are true.',
    whichLie: 'Which one is the lie?',
    revealTitle: 'And the lie is…',
    pickedBy: (names: string) => `picked by ${names}`,
    nobodyPicked: 'nobody picked it',
  },
  bg: {
    round: (a: number, b: number) => `Рунд ${a} от ${b}`,
    writeTitle: 'Напиши две истини и една лъжа за себе си',
    truthOne: 'Първа истина',
    truthTwo: 'Втора истина',
    lie: 'Лъжата',
    truthOneExample: 'например: спах една нощ на летището',
    truthTwoExample: 'нещо вярно, което никой няма да повярва',
    lieExample: 'нещо невярно, което всички ще повярват',
    send: 'Изпрати',
    sent: 'Готово',
    waiting: 'Чакаме още',
    defend: 'Защитавай се на глас!',
    defendHint: 'Всички виждат тези три. Кълни се, че и трите са верни.',
    whichLie: 'Кое е лъжата?',
    revealTitle: 'И лъжата е…',
    pickedBy: (names: string) => `посочено от: ${names}`,
    nobodyPicked: 'никой не го посочи',
  },
} satisfies Record<Lang, unknown>
