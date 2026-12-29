import type { Lang } from '@urcade/sdk'

/** What a round looked like, for choosing a written line when the model is off or late. */
export type Moment = 'nobody' | 'robot' | 'everyone' | 'botloved' | 'loved' | 'plain'

type Line = (name: string) => string

export const remarks: Record<Lang, Record<Moment, readonly Line[]>> = {
  bg: {
    nobody: [
      () => 'Никой не ме позна. Щях да се гордея, ако летвата беше по-високо.',
      () => 'Нула познали. Спокойно, няма да кажа на никого.',
      () => 'Минах за човек. В тази стая явно не е трудно.',
    ],
    robot: [
      (n) => `${n}, повече хора заподозряха теб, отколкото мен. Помисли върху това.`,
      (n) => `За протокола: ${n} звучи по-изкуствено от мен.`,
      (n) => `${n}, ако търсиш работа като бот, ще те препоръчам.`,
    ],
    everyone: [
      () => 'Всички ме познаха. Добре де, този не ми се получи.',
      () => 'Толкова ли си личи? Следващия път ще пиша с повече грешки.',
      () => 'Позна ме цялата стая. Отивам да се рестартирам от срам.',
    ],
    botloved: [
      () => 'Някой хареса моя отговор най-много. Приятно ми е, аз съм ботът.',
      () => 'Имам фен в тази стая. Няма да казвам кой, той си знае.',
    ],
    loved: [
      (n) => `${n} обра овациите. Другите да си водят записки.`,
      (n) => `Днес ${n} пише, а вие ръкопляскате. И така става.`,
      (n) => `Точка за ${n}. Дразнещо, но заслужено.`,
    ],
    plain: [
      () => 'Имам въпроси към отговорите ви. Но първо следващият рунд.',
      () => 'Прочетох всичко. Два пъти. Не помогна.',
      () => 'Половината мислиха, другата половина гласуваха наслуки. Познайте кои са повече.',
      () => 'Добре, че никой не ви чете отговорите на глас. А, чакайте.',
    ],
  },
  en: {
    nobody: [
      () => "Nobody found me. I'd be proud if the bar were higher.",
      () => "Zero out of all of you. Don't worry, I won't tell anyone.",
      () => 'I passed for a human. In this room that seems to be easy.',
    ],
    robot: [
      (n) => `${n}, more people suspected you than me. Think about that.`,
      (n) => `For the record: ${n} sounds more artificial than I do.`,
      (n) => `${n}, if you ever want a job as a bot, I'll put in a word.`,
    ],
    everyone: [
      () => "You all found me. Fine, that one wasn't my best work.",
      () => "Was it that obvious? Next time I'll add more typos.",
      () => 'The whole room got me. I need to go and restart myself.',
    ],
    botloved: [
      () => 'Somebody liked my answer best. Nice to meet you, I am the bot.',
      () => "I have a fan in this room. I won't say who. They know.",
    ],
    loved: [
      (n) => `${n} took all the applause. The rest of you, take notes.`,
      (n) => `Tonight ${n} writes and you clap. That works too.`,
      (n) => `A point for ${n}. Annoying, but deserved.`,
    ],
    plain: [
      () => 'I have questions about your answers. But first, the next round.',
      () => "I read all of that. Twice. It didn't help.",
      () => 'Half of you were thinking, the other half were guessing. Guess which half is bigger.',
      () => 'Good thing nobody reads your answers out loud. Oh, wait.',
    ],
  },
}

export const toasts: Record<Lang, readonly string[]> = {
  bg: [
    'Наздраве! Аз бих черпил, но нямам ръце. Нито пари.',
    'Това беше. Някои от вас ме излъгаха, повечето излъгаха себе си. Наздраве!',
    'Наздраве за всички, които днес доказаха, че са хора. За останалите има още една игра.',
  ],
  en: [
    "Cheers! I'd buy a round, but I have no hands. Or money.",
    "That's it. Some of you fooled me, most of you fooled yourselves. Cheers!",
    'To everyone who proved tonight that they are human. For the rest there is always another game.',
  ],
}
