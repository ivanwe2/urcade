import type { Lang, Text } from '@urcade/sdk'
import type { GameText } from '@urcade/ui'
import type { Topic } from './questions/types.ts'

export const teams: readonly { icon: string; name: Text }[] = [
  { icon: '🦊', name: { bg: 'Лисиците', en: 'Foxes' } },
  { icon: '🐻', name: { bg: 'Мечките', en: 'Bears' } },
  { icon: '🦉', name: { bg: 'Совите', en: 'Owls' } },
  { icon: '🐺', name: { bg: 'Вълците', en: 'Wolves' } },
]

export const topicNames: Record<Topic, Text & { icon: string }> = {
  tech: { icon: '💾', bg: 'Технологии', en: 'Technology' },
  science: { icon: '🔭', bg: 'Наука и природа', en: 'Science and nature' },
  places: { icon: '🧭', bg: 'По света', en: 'Around the world' },
  history: { icon: '🏺', bg: 'История', en: 'History' },
  screen: { icon: '🎬', bg: 'Филми и сериали', en: 'Films and series' },
  music: { icon: '🎧', bg: 'Музика', en: 'Music' },
  play: { icon: '🎲', bg: 'Спорт и игри', en: 'Sport and games' },
  life: { icon: '🍜', bg: 'Храна, марки и навици', en: 'Food, brands and habits' },
  words: { icon: '💬', bg: 'Думи и езици', en: 'Words and languages' },
  art: { icon: '🎨', bg: 'Изкуство и книги', en: 'Art and books' },
}

type LastView = { teams: { points: number }[] }

/** What the lobby, the scoreboard and the results say about this game. */
export const text: GameText = {
  name: { en: 'Team Quiz', bg: 'Отборен куиз' },
  about: { en: 'Everyone answers, the team decides. Questions in Bulgarian for now', bg: 'Всеки отговаря, отборът решава' },
  rules: {
    en: [
      "Everyone answers on their own phone. What most of a team chose is the team's answer.",
      'You see your teammates’ votes and can change yours, so talk. The captain breaks ties.',
      'Five stages, one of them with photos. In the last one you bet your points.',
    ],
    bg: [
      'Всеки отговаря от своя телефон. Отговорът на отбора е този с най-много гласове.',
      'Виждаш гласовете на своите и можеш да смениш своя, затова спорете. При равенство решава капитанът.',
      'Пет кръга, единият е със снимки. В последния залагате точките си.',
    ],
  },
  reasons: {
    right: { en: 'right answer', bg: 'верен отговор' },
    closest: { en: 'closest guess', bg: 'най-близко предположение' },
  },
  awards: {
    brain: { en: 'Brain of the evening', bg: 'Мозъкът на вечерта' },
    unheard: { en: 'Knew it, but nobody listened', bg: 'Знаеше, но кой да слуша' },
    eye: { en: 'Best guesser', bg: 'Точно око' },
  },
  refused: {
    'no-such-team': { en: 'There is no such team.', bg: 'Няма такъв отбор.' },
    'team-full': { en: 'That team is full.', bg: 'Този отбор е пълен.' },
  },
  winners: (view) => {
    const points = (view as LastView).teams.map((t) => t.points)
    const best = teams.filter((_, i) => points[i] === Math.max(...points))
    const all = (lang: Lang) => best.map((t) => `${t.icon} ${t.name[lang]}`).join(' + ')
    return { bg: all('bg'), en: all('en') }
  },
}

/** Labels and buttons follow the language of each phone. */
export const words = {
  en: {
    pick: 'Pick your team',
    pickHint: 'Sit together if you can.',
    shuffled: 'Find your team',
    full: 'full',
    points: (n: number) => `${n}`,
    worth: (n: number) => (n === 1 ? '1 point' : `${n} points`),
    stage: (n: number) => `Stage ${n} of 5`,
    question: (a: number, b: number) => `Question ${a} of ${b}`,
    stages: {
      warmup: { title: 'Warm-up', hint: 'A bit of everything. Talk, vote, change your mind.' },
      topic: { title: 'Your topic', hint: 'First everyone votes for the topic.' },
      close: { title: 'Close-up', hint: 'You see a small piece of a photo. What is it?' },
      number: { title: 'The number', hint: "Everyone guesses. Your team's guess is the one in the middle. The closest team gets 3." },
      final: { title: 'All or nothing', hint: 'One hard question. You see the topic and bet first.' },
    },
    piece: 'A piece of a photo',
    whole: 'The whole photo',
    captain: 'captain',
    youAreCaptain: "You're the captain: with a tie, your vote decides.",
    topicTitle: 'What should it be about?',
    topicHint: 'Everyone votes, the most votes win.',
    ours: 'Your team says',
    nothing: 'nothing yet',
    tie: 'a tie',
    guessSend: 'Our team gets it',
    guessYours: 'Your guess',
    guessChange: 'Change it',
    guessLabel: 'Your number',
    guessHint: 'Talk first. The middle guess counts.',
    back: 'Delete',
    middle: 'The middle',
    betTitle: 'How much do you bet?',
    betHint: 'The question is hard. Wrong, and the bet is gone.',
    bets: ['Nothing', 'Half', 'Everything'],
    staked: (n: number) => `bet ${n}`,
    noAnswer: 'no answer',
    answer: 'The answer',
    knewBetter: (names: string) => `Knew it, but nobody listened: ${names}`,
    watching: "You'll get a team in the next stage.",
  },
  bg: {
    pick: 'Избери отбор',
    pickHint: 'Ако може, седнете заедно.',
    shuffled: 'Намери отбора си',
    full: 'пълен',
    points: (n: number) => `${n}`,
    worth: (n: number) => (n === 1 ? '1 точка' : `${n} точки`),
    stage: (n: number) => `Кръг ${n} от 5`,
    question: (a: number, b: number) => `Въпрос ${a} от ${b}`,
    stages: {
      warmup: { title: 'Загрявка', hint: 'От всичко по малко. Говорете, гласувайте, размислете.' },
      topic: { title: 'Вашата тема', hint: 'Първо всички гласуват за темата.' },
      close: { title: 'Отблизо', hint: 'Виждате малко парче от снимка. Какво е това?' },
      number: { title: 'Числото', hint: 'Всеки дава число. За отбора важи средното по ред. Най-близкият отбор взима 3 точки.' },
      final: { title: 'Всичко или нищо', hint: 'Един труден въпрос. Виждате темата и първо залагате.' },
    },
    piece: 'Парче от снимка',
    whole: 'Цялата снимка',
    captain: 'капитан',
    youAreCaptain: 'Ти си капитан: при равенство твоят глас решава.',
    topicTitle: 'За какво да са въпросите?',
    topicHint: 'Гласуват всички, печели темата с най-много гласове.',
    ours: 'Отборът казва',
    nothing: 'още нищо',
    tie: 'равенство',
    guessSend: 'Готово',
    guessYours: 'Твоето число',
    guessChange: 'Промени го',
    guessLabel: 'Твоето число',
    guessHint: 'Първо се разберете. Важи средното число.',
    back: 'Изтрий',
    middle: 'По средата',
    betTitle: 'Колко залагате?',
    betHint: 'Въпросът е труден. Сгрешите ли, залогът изгаря.',
    bets: ['Нищо', 'Половината', 'Всичко'],
    staked: (n: number) => `залог ${n}`,
    noAnswer: 'без отговор',
    answer: 'Отговорът',
    knewBetter: (names: string) => `Знаеше, но кой да слуша: ${names}`,
    watching: 'В следващия кръг влизаш в отбор.',
  },
} satisfies Record<Lang, unknown>
