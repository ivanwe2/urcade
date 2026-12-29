import type { GameText } from '@urcade/ui'
import type { Lang } from '@urcade/sdk'

/** What the lobby, the scoreboard and the results say about this game. */
export const text: GameText = {
  name: { en: 'Two Truths and a Lie', bg: 'Две истини и една лъжа' },
  about: { en: 'Write two truths and a lie about yourself. Then the others look for the lie', bg: 'Напиши две истини и една лъжа за себе си. После другите търсят лъжата' },
  rules: {
    en: [
      'Everyone writes two truths and a lie about themselves.',
      'One person at a time: the others pick which of the three is the lie.',
      '2 points for finding the lie. 1 point for the author for everyone fooled.',
    ],
    bg: [
      'Всеки пише две истини и една лъжа за себе си.',
      'По един човек наведнъж: другите избират коя от трите е лъжата.',
      '2 точки за позната лъжа. 1 точка за автора за всеки, който е заблуден.',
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
    'your-own': { en: "That's your own round. Defend yourself out loud.", bg: 'Това е твоят рунд. Защити се на глас.' },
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
    truthOneExample: 'e.g. I once slept in a treehouse',
    truthTwoExample: 'e.g. I can whistle with three fingers',
    lieExample: 'e.g. I have never eaten pizza',
    send: 'Send',
    sent: 'Got it',
    waiting: 'Still waiting for',
    defend: 'Defend yourself out loud!',
    defendHint: 'Your three statements are on screen. Talk your way out of it.',
    theLie: 'the lie',
    whoseTurn: (n: string) => `${n}'s turn`,
    whichLie: 'Which one is the lie?',
    picked: 'Picked',
    revealTitle: 'The lie was',
    pickedBy: (names: string) => `Picked by ${names}`,
    nobodyPicked: 'Nobody picked it',
    noPicks: 'Nobody picked anything',
  },
  bg: {
    round: (a: number, b: number) => `Рунд ${a} от ${b}`,
    writeTitle: 'Напиши две истини и една лъжа за себе си',
    truthOne: 'Първа истина',
    truthTwo: 'Втора истина',
    lie: 'Лъжата',
    truthOneExample: 'напр. веднъж спах в дървено къщиче',
    truthTwoExample: 'напр. мога да свиря на три пръста',
    lieExample: 'напр. никога не съм ял пица',
    send: 'Изпрати',
    sent: 'Готово',
    waiting: 'Чакаме още',
    defend: 'Защити се на глас!',
    defendHint: 'Трите ти твърдения са на екрана. Излизай от ситуацията с приказки.',
    theLie: 'лъжата',
    whoseTurn: (n: string) => `Рундът е на ${n}`,
    whichLie: 'Коя е лъжата?',
    picked: 'Избрано',
    revealTitle: 'Лъжата беше',
    pickedBy: (names: string) => `Избрана от ${names}`,
    nobodyPicked: 'Никой не я избра',
    noPicks: 'Никой не избра нищо',
  },
} satisfies Record<Lang, unknown>
