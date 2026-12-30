import { defineGame, inLanguage, refuse, z, type Ctx, type Info, type PlayerId } from '@urcade/sdk'
import { anyAnswer, questions } from './backup.ts'
import { answerPrompt, questionPrompt, remarkPrompt, screenPrompt, toastPrompt, type Flavour, type Tone } from './prompts.ts'
import { remarks, toasts, type Moment } from './remarks.ts'
import { givesItselfAway, key, plain, speaksTo, tagged, untagged } from './words.ts'

/** The most human answers on screen. The bot's comes on top. */
const SHOWN = 6
const ANSWERS_NEEDED = 3
/** Long enough to read the board and what the host says about it. */
const SCORES_S = 11
const LENGTHS = { normal: { people: 8, bot: 4 }, short: { people: 4, bot: 2 } } as const

/** `by` is null for the bot's questions, and when the author isn't in this game. */
type Question = { text: string; by: PlayerId | null; fromBot: boolean }
type Shown = { id: number; text: string; by: PlayerId | null }

type Round = {
  question: Question
  /** Two answers from the backup list that fit the question, or any that fit everything. */
  prepared: string[]
  answers: Record<PlayerId, string>
  bot: { answer: string; spare: string } | null
  shown: Shown[]
  votes: Record<PlayerId, { bot: number; favourite: number | null }>
}

export type State = {
  round: number
  rounds: number
  drafts: Record<PlayerId, Question>
  topics: Record<PlayerId, string>
  screened: boolean
  /** People's questions that are still to come. */
  queue: Question[]
  /** Questions that don't fit in this game. The next one in this room starts with them. */
  later: Question[]
  /** The bot's next question, once it's written. */
  next: { text: string; prepared: string[] } | null
  now: Round | null
  /** Too few answers: this round isn't played. */
  void: boolean
  asked: string[]
  /** `shown` when everyone has seen it. Only those may ever be quoted with a name. */
  said: Record<PlayerId, { question: string; answer: string; shown: boolean }[]>
  shownTimes: Record<PlayerId, number>
  /** Backup questions already used in this room, by number. */
  used: number[]
  target: PlayerId | null
  /** What the host says about this round, once it's written. Kept back until everything is revealed. */
  remark: string | null
  /** Its earlier lines, so it doesn't repeat itself. */
  remarks: string[]
  toast: string | null
  tally: { found: Record<PlayerId, number>; favourite: Record<PlayerId, number>; suspected: Record<PlayerId, number> }
}

type Memory = { later: Question[]; used: number[] }

const lengthOf = (info: Info) => LENGTHS[info.options.length as keyof typeof LENGTHS] ?? LENGTHS.normal
const bump = (counts: Record<PlayerId, number>, id: PlayerId) => {
  counts[id] = (counts[id] ?? 0) + 1
}
/** What this player wrote and everyone has seen. */
const publicAnswers = (state: State, id: PlayerId) => (state.said[id] ?? []).filter((s) => s.shown).map(({ question, answer }) => ({ question, answer }))
const namesIn = (info: Info) => info.players.map((p) => p.name)
const nameOf = (info: Info, id: PlayerId) => info.players.find((p) => p.id === id)?.name ?? ''

/** A question from the list that this room hasn't had. */
function backupQuestion(state: State, ctx: Pick<Ctx, 'random' | 'lang'>): { text: string; prepared: string[] } {
  const all = questions[ctx.lang]
  const fresh = all.map((_, i) => i).filter((i) => !state.used.includes(i))
  if (fresh.length === 0) state.used = []
  const i = ctx.random.pick(fresh.length ? fresh : all.map((_, n) => n))
  state.used.push(i)
  return { text: all[i]!.question, prepared: [...all[i]!.answers] }
}

function askForQuestion(state: State, ctx: Ctx, seconds: number): void {
  const others = ctx.present.filter((id) => id !== state.target)
  const roast = ctx.options.tone !== 'gentle'
  const target = roast && others.length > 0 && ctx.random.next() < 0.75 ? ctx.random.pick(others) : null
  state.target = target
  state.next = null
  ctx.ask('question', {
    system: questionPrompt(ctx.lang, ctx.options.tone as Tone, ctx.options.flavour as Flavour),
    input: {
      players: ctx.players.map((p) => p.name),
      target: target && { name: nameOf(ctx, target), said: publicAnswers(state, target).slice(-6) },
      asked: state.asked.slice(-20),
      avoid: Object.values(state.topics),
    },
    seconds,
    fallback: { question: '' },
  })
}

/** Starts the next round, or ends the game when there is none. */
function nextRound(state: State, ctx: Ctx): string | void {
  if (state.round >= state.rounds) return finish(state, ctx)
  state.round++
  state.void = false
  const fromPeople = state.queue.shift()
  let question: Question
  let prepared: string[] = []
  if (fromPeople) question = fromPeople
  else {
    const next = state.next ?? backupQuestion(state, ctx)
    question = { text: next.text, by: null, fromBot: true }
    prepared = next.prepared
    state.next = null
  }
  state.asked.push(question.text)
  state.now = { question, prepared, answers: {}, bot: null, shown: [], votes: {} }
  return 'write'
}

function finish(state: State, ctx: Ctx): void {
  const leaders = (counts: Record<PlayerId, number>) => {
    const most = Math.max(0, ...Object.values(counts))
    const best = Object.keys(counts).filter((id) => counts[id] === most)
    return most > 0 && best.length <= 2 ? best : []
  }
  for (const id of leaders(state.tally.found)) ctx.award(id, 'detective')
  for (const id of leaders(state.tally.favourite)) ctx.award(id, 'favourite')
  for (const id of leaders(state.tally.suspected)) ctx.award(id, 'robot')
  ctx.remember({ later: [...state.queue, ...state.later], used: state.used } satisfies Memory)
  ctx.say(state.toast ?? ctx.random.pick(toasts[ctx.lang]))
  ctx.finish()
}

/** How often each answer on screen was taken for the bot's, and how often it was the favourite. */
function countVotes(round: Round) {
  const votes = Object.values(round.votes)
  return round.shown.map((a) => ({
    ...a,
    suspected: votes.filter((v) => v.bot === a.id).length,
    liked: votes.filter((v) => v.favourite === a.id).length,
  }))
}

/** A written line that fits what happened. */
function writtenRemark(state: State, round: Round, ctx: Ctx): string {
  const counted = countVotes(round)
  const bot = counted.find((a) => a.by === null)!
  const people = counted.filter((a) => a.by !== null)
  const top = (what: 'suspected' | 'liked') => [...people].sort((a, b) => b[what] - a[what])[0]
  const robot = top('suspected')
  const loved = top('liked')
  const voters = Object.keys(round.votes).length
  const [moment, who]: [Moment, PlayerId | null] =
    voters === 0 ? ['plain', null]
    : robot && robot.suspected >= 2 && robot.suspected > bot.suspected ? ['robot', robot.by]
    : bot.suspected === 0 ? ['nobody', null]
    : bot.suspected === voters ? ['everyone', null]
    : bot.liked > 0 ? ['botloved', null]
    : loved && loved.liked >= 2 ? ['loved', loved.by]
    : ['plain', null]
  const name = who ? nameOf(ctx, who) : ''
  // The same joke twice is worse than one that fits less, whoever it was about the first time.
  const told = (line: (name: string) => string) => ctx.players.some((p) => state.remarks.includes(line(p.name)))
  const fresh = (m: Moment) => remarks[ctx.lang][m].filter((line) => !told(line))
  // Nor is the same person funny twice in a row.
  const again = name !== '' && state.remarks.at(-1)?.includes(name)
  const choices = [again ? [] : fresh(moment), fresh('plain'), remarks[ctx.lang].plain].find((lines) => lines.length > 0)!
  return ctx.random.pick(choices)(name)
}

/** The host writes its line while the answers turn over, so nobody waits for it. */
function askForRemark(state: State, ctx: Ctx, revealSeconds: number): void {
  const round = state.now!
  const tone = ctx.options.tone as Tone
  const avoid = Object.values(state.topics)
  const counted = countVotes(round)
  state.remark = null
  ctx.ask('remark', {
    system: remarkPrompt(ctx.lang, tone),
    input: {
      question: round.question.text,
      askedBy: round.question.fromBot ? 'you' : round.question.by && nameOf(ctx, round.question.by),
      yours: counted.filter((a) => a.by === null).map(({ text, suspected, liked }) => ({ text, suspected, liked }))[0],
      answers: counted.filter((a) => a.by !== null).map(({ by, text, suspected, liked }) => ({ name: nameOf(ctx, by!), text, suspected, liked })),
      foundYou: Object.keys(round.votes).filter((id) => counted[round.votes[id]!.bot]!.by === null).map((id) => nameOf(ctx, id)),
      before: state.remarks.slice(-5),
      avoid,
    },
    // A little into the scores at the latest. By then a written line is better than none.
    seconds: revealSeconds + 3,
    tag: String(state.round),
    fallback: { line: writtenRemark(state, round, ctx) },
  })
  if (state.round < state.rounds) return
  ctx.ask('toast', {
    system: toastPrompt(ctx.lang, tone),
    input: {
      players: ctx.players.map(({ id, name }) => {
        const mine = counted.find((a) => a.by === id)
        const right = round.votes[id] && counted[round.votes[id].bot]!.by === null
        return {
          name,
          foundTheBot: (state.tally.found[id] ?? 0) + (right ? 1 : 0),
          answersLiked: (state.tally.favourite[id] ?? 0) + (mine?.liked ?? 0),
          mistakenForTheBot: (state.tally.suspected[id] ?? 0) + (mine?.suspected ?? 0),
        }
      }),
      best: ctx.random.shuffle(ctx.players.flatMap(({ id, name }) => publicAnswers(state, id).map((s) => ({ name, ...s })))).slice(0, 10),
      before: state.remarks.slice(-5),
      avoid,
    },
    seconds: revealSeconds + SCORES_S - 1,
    fallback: { line: ctx.random.pick(toasts[ctx.lang]) },
  })
}

const tidy = (line: string) => line.replace(/\s+/g, ' ').trim()
const goodLine = (line: string, most: number, lang: Info['lang']) => {
  const { length } = tidy(line)
  return length >= 8 && length <= most && inLanguage(line, lang)
}

const revealSeconds = (state: State) => 6 + 1.5 * state.now!.shown.length

/** Picks who is shown: those who were shown least come first. */
function chooseShown(state: State, round: Round, ctx: Ctx): void {
  const authors = ctx.random
    .shuffle(Object.keys(round.answers).sort())
    .sort((a, b) => (state.shownTimes[a] ?? 0) - (state.shownTimes[b] ?? 0))
    .slice(0, SHOWN)
  for (const id of authors) bump(state.shownTimes, id)

  const taken = new Set(Object.values(round.answers).map(key))
  const own = round.bot ? [round.bot.answer, round.bot.spare] : []
  const spares = [...ctx.random.shuffle(round.prepared), ...ctx.random.shuffle(anyAnswer[ctx.lang])]
  // With twenty people someone may even have written a spare one, so there's always a last resort.
  const bot = [...own, ...spares].find((text) => !taken.has(key(text))) ?? spares[0]!

  const answers: Omit<Shown, 'id'>[] = [...authors.map((by) => ({ text: round.answers[by]!, by })), { text: tagged(plain(bot), namesIn(ctx)), by: null }]
  round.shown = ctx.random.shuffle(answers).map((a, id) => ({ id, ...a }))
}

export default defineGame({
  id: 'whobot',
  name: { en: "Who's the Bot", bg: 'Кой е ботът' },
  players: [4, 20],
  options: {
    length: {
      name: { en: 'Length', bg: 'Дължина' },
      values: { normal: { en: 'Normal', bg: 'Нормална' }, short: { en: 'Short', bg: 'Кратка' } },
      default: 'normal',
    },
    tone: {
      name: { en: 'Tone', bg: 'Тон' },
      values: { roast: { en: 'Full roast', bg: 'Без милост' }, gentle: { en: 'Gentle', bg: 'По-кротко' } },
      default: 'roast',
    },
    flavour: {
      name: { en: 'Questions', bg: 'Въпроси' },
      values: {
        mixed: { en: 'Mixed', bg: 'Всякакви' },
        us: { en: 'About us', bg: 'За нас' },
        rather: { en: 'Would you rather', bg: 'Кое предпочиташ' },
        confess: { en: 'Confessions', bg: 'Признания' },
        imagine: { en: 'What if', bg: 'Какво ако' },
      },
      default: 'mixed',
    },
    mode: {
      name: { en: 'Points', bg: 'Точки' },
      values: { fair: { en: 'Fair', bg: 'Честни' }, tricky: { en: 'Tricky: fool people for points', bg: 'Хитри: точки и за заблуда' } },
      default: 'fair',
    },
  },

  setup: (ctx): State => {
    const memory = ctx.memory as Memory | null
    return {
      round: 0,
      rounds: 0,
      drafts: {},
      topics: {},
      screened: false,
      queue: [],
      later: (memory?.later ?? []).map((q) => ({ ...q, by: ctx.players.some((p) => p.id === q.by) ? q.by : null })),
      next: null,
      now: null,
      void: false,
      asked: [],
      said: {},
      shownTimes: {},
      used: memory?.used ?? [],
      target: null,
      remark: null,
      remarks: [],
      toast: null,
      tally: { found: {}, favourite: {}, suspected: {} },
    }
  },
  start: 'prepare',

  phases: {
    /** Everyone writes a question for the group. */
    prepare: {
      seconds: 60,
      cue: 'start',
      moves: {
        question: {
          input: z.object({ question: z.string().max(120), topic: z.string().max(60) }),
          run(state, { player, input }, ctx) {
            const text = tagged(input.question.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim(), namesIn(ctx))
            const topic = input.topic.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim()
            if (text && key(text).length < 3) refuse('question-too-short')
            if (text) state.drafts[player] = { text, by: player, fromBot: false }
            if (topic) state.topics[player] = topic
          },
        },
      },
      end(state, ctx) {
        const seen = new Set<string>()
        const all = [...state.later, ...ctx.random.shuffle(Object.keys(state.drafts).sort().map((id) => state.drafts[id]!))].filter((q) => {
          const same = seen.has(key(q.text))
          seen.add(key(q.text))
          return !same
        })
        const { people, bot } = lengthOf(ctx)
        state.queue = all.slice(0, people)
        state.later = all.slice(people)
        state.rounds = state.queue.length + bot
        return 'mix'
      },
    },

    /** A short breath: the rules, while the bot looks through the questions. */
    mix: {
      seconds: 20,
      minSeconds: 5,
      start(state, ctx) {
        const avoid = Object.values(state.topics)
        if (avoid.length > 0 && state.queue.length > 0) {
          ctx.ask('screen', {
            system: screenPrompt,
            input: { questions: state.queue.map((q, number) => ({ number, question: q.text })), avoid },
            seconds: 18,
            fallback: { hits: [] },
          })
        } else state.screened = true
        if (state.queue.length === 0) askForQuestion(state, ctx, 18)
      },
      done: (state) => state.screened && (state.queue.length > 0 || state.next !== null),
      end: nextRound,
    },

    write: {
      seconds: 60,
      cue: 'write',
      letIn: true,
      start(state, ctx) {
        ctx.say(null)
        const round = state.now!
        const examples = ctx.random.shuffle(Object.keys(state.said).sort().flatMap((id) => state.said[id]!)).slice(0, 8).map(({ question, answer }) => ({ question, answer }))
        ctx.ask('answer', {
          system: answerPrompt(ctx.lang),
          input: { question: round.question.text, players: ctx.players.map((p) => p.name), examples },
          seconds: 40,
          fallback: { answer: '', spare: '' },
        })
      },
      moves: {
        answer: {
          input: z.object({ text: z.string().max(80) }),
          run(state, { player, input }, ctx) {
            const text = tagged(plain(input.text), namesIn(ctx))
            if (!text) refuse('empty')
            state.now!.answers[player] = text
          },
        },
      },
      done: (state, info) => state.now!.bot !== null && info.present.every((id) => info.moved.includes(id)),
      end(state, ctx) {
        const round = state.now!
        const enough = Object.keys(round.answers).length >= ANSWERS_NEEDED
        if (enough) chooseShown(state, round, ctx)
        for (const [id, answer] of Object.entries(round.answers)) {
          ;(state.said[id] ??= []).push({ question: round.question.text, answer, shown: round.shown.some((a) => a.by === id) })
        }
        return enough ? 'vote' : 'toofew'
      },
      /** The host doesn't like the question: on to the next one. */
      skip: nextRound,
    },

    toofew: {
      seconds: 5,
      start(state, ctx) {
        state.void = true
        if (state.queue.length === 0 && state.round < state.rounds && !state.next) askForQuestion(state, ctx, 4)
      },
      end: nextRound,
    },

    vote: {
      seconds: 45,
      cue: 'vote',
      start(state, ctx) {
        // The next question is written while people vote, so nobody waits for it.
        if (state.queue.length === 0 && state.round < state.rounds) askForQuestion(state, ctx, 32)
      },
      moves: {
        vote: {
          input: z.object({ bot: z.int().min(0).max(SHOWN), favourite: z.int().min(0).max(SHOWN).nullable() }),
          run(state, { player, input }) {
            const { shown, votes } = state.now!
            for (const id of [input.bot, input.favourite]) {
              if (id === null) continue
              if (!shown[id]) refuse('no-such-answer')
              if (shown[id]!.by === player) refuse('your-own')
            }
            votes[player] = input
          },
        },
      },
      end: () => 'reveal',
    },

    reveal: {
      cue: 'reveal',
      seconds: (state) => revealSeconds(state),
      start: (state, ctx) => askForRemark(state, ctx, revealSeconds(state)),
      end(state, ctx) {
        const { shown, votes } = state.now!
        for (const [voter, vote] of Object.entries(votes)) {
          const suspect = shown[vote.bot]!.by
          if (suspect === null) {
            ctx.score(voter, 2, 'found')
            bump(state.tally.found, voter)
          } else {
            bump(state.tally.suspected, suspect)
            if (ctx.options.mode === 'tricky') ctx.score(suspect, 1, 'fooled')
          }
          const favourite = vote.favourite === null ? null : shown[vote.favourite]!.by
          if (favourite) {
            ctx.score(favourite, 1, 'favourite')
            bump(state.tally.favourite, favourite)
          }
        }
        return 'scores'
      },
    },

    scores: {
      seconds: SCORES_S,
      scoreboard: true,
      // Not sooner: it would give away what is still turning over on the screens.
      start: (state, ctx) => ctx.say(state.remark),
      end: nextRound,
    },
  },

  asks: {
    /** Which of the people's questions touch a topic somebody asked to avoid. */
    screen: {
      shape: z.object({ hits: z.array(z.int()) }),
      run(state, { data }, ctx) {
        const kept = state.queue.filter((_, i) => !data.hits.includes(i))
        state.queue = kept
        state.screened = true
        if (kept.length === 0) askForQuestion(state, ctx, 18)
      },
    },

    remark: {
      shape: z.object({ line: z.string() }),
      check: (_state, { line }, { lang }) => goodLine(line, 260, lang),
      run(state, { data, tag }, ctx) {
        if (tag !== String(state.round)) return // about a round that's gone
        state.remark = untagged(tidy(data.line), namesIn(ctx))
        state.remarks.push(state.remark)
        if (ctx.phase === 'scores') ctx.say(state.remark)
      },
    },

    toast: {
      shape: z.object({ line: z.string() }),
      check: (_state, { line }, { lang }) => goodLine(line, 380, lang),
      run(state, { data }, ctx) {
        state.toast = untagged(tidy(data.line), namesIn(ctx))
      },
    },

    question: {
      shape: z.object({ question: z.string() }),
      check: (state, { question }, { lang, players }) =>
        question.trim().length >= 10 &&
        question.length <= 140 &&
        inLanguage(question, lang) &&
        !givesItselfAway(question) &&
        !speaksTo(question, players.map((p) => p.name)) &&
        !state.asked.some((q) => key(q) === key(question)),
      run(state, { data, live }, ctx) {
        state.next = live ? { text: tagged(data.question.replace(/\s+/g, ' ').trim(), namesIn(ctx)), prepared: [] } : backupQuestion(state, ctx)
      },
    },

    answer: {
      shape: z.object({ answer: z.string(), spare: z.string() }),
      check: (_state, { answer, spare }) =>
        [answer, spare].every((text) => plain(text).length > 0 && text.length <= 80 && !givesItselfAway(text)),
      run(state, { data, live }, ctx) {
        const [answer, spare] = live ? [data.answer, data.spare] : ctx.random.shuffle(state.now!.prepared.length ? state.now!.prepared : anyAnswer[ctx.lang])
        state.now!.bot = { answer: plain(answer!), spare: plain(spare!) }
      },
    },
  },

  view(state, { player, phase }) {
    const { now } = state
    const open = phase === 'reveal' || phase === 'scores'
    const voting = phase === 'vote' || open
    return {
      round: state.round,
      rounds: state.rounds,
      draft: player ? { question: state.drafts[player]?.text ?? '', topic: state.topics[player] ?? '' } : null,
      question: now && { text: now.question.text, fromBot: now.question.fromBot, by: open ? now.question.by : null },
      mine: (player && now?.answers[player]) || null,
      answers: now && voting ? now.shown.map((a) => ({ id: a.id, text: a.text, mine: a.by !== null && a.by === player })) : [],
      vote: (player && now?.votes[player]) || null,
      reveal:
        now && open
          ? {
              bot: now.shown.find((a) => a.by === null)!.id,
              authors: Object.fromEntries(now.shown.map((a) => [a.id, a.by])),
              votes: now.votes,
            }
          : null,
      void: state.void,
    }
  },

  /** Everything hidden changes places: who wrote what, which answer is the bot's, what is still to come. */
  twin(state, { player, phase }, random) {
    const twin = structuredClone(state)
    const open = phase === 'reveal' || phase === 'scores'
    const others = (ids: string[]) => ids.filter((id) => id !== player)
    twin.queue = random.shuffle(twin.queue).map((q) => ({ ...q, text: `${q.text}?` }))
    twin.later = []
    twin.next = twin.next ? null : { text: 'A twin has another question', prepared: [] }
    twin.target = null
    if (phase !== 'scores') twin.remark = twin.remark ? null : 'A twin says something else'
    twin.toast = null
    for (const id of others(Object.keys(twin.drafts))) twin.drafts[id]!.text += '?'
    for (const id of others(Object.keys(twin.topics))) twin.topics[id] += '!'
    const { now } = twin
    if (now && !open) {
      if (!now.question.fromBot) now.question.by = random.pick([null, 'p1', 'p2', 'p3'])
      now.bot = now.bot ? null : { answer: 'twin', spare: 'twin' }
      for (const id of others(Object.keys(now.answers))) now.answers[id] += ' twin'
      for (const id of others(Object.keys(now.votes))) now.votes[id] = { bot: 0, favourite: null }
      const free = now.shown.filter((a) => a.by === null || a.by !== player)
      const authors = random.shuffle(free.map((a) => a.by))
      free.forEach((a, i) => {
        a.by = authors[i]!
      })
    }
    return twin
  },

  guide: {
    play: `Everyone answers the same question, and so does a hidden bot that belongs to the game. Then everyone votes for the answer they think the bot wrote. You are a player like the others, and they can see that you are an AI.
Phase "prepare": write a question for the group, and if you like a topic the bot should avoid. Leave both empty to skip.
Phase "write": answer view.question.text the way a person at a party would: short, a little careless, in the language of the room.
Phase "vote": view.answers are all the answers. The ones with mine = true are yours, you can't vote for them.
You get 2 points for finding the bot, and 1 for everyone whose favourite is your answer.`,
    moves: {
      question: 'question: one question for everybody, up to 120 characters, or "". topic: something the bot should never ask about, or "".',
      answer: 'text: your answer, up to 80 characters.',
      vote: "bot: the id of the answer you think the bot wrote. favourite: the id of the best answer that isn't yours, or null.",
    },
  },

  bot(view, { phase, random, lang }) {
    if (phase === 'prepare') {
      const write = random.next() < 0.8
      return {
        move: 'question',
        input: {
          question: write ? random.pick(questions[lang]).question : '',
          topic: random.next() < 0.1 ? `topic ${random.int(1, 9)}` : '',
        },
      }
    }
    if (phase === 'write') return { move: 'answer', input: { text: random.pick(anyAnswer[lang]) } }
    if (phase === 'vote') {
      const others = view.answers.filter((a) => !a.mine)
      return { move: 'vote', input: { bot: random.pick(others).id, favourite: random.next() < 0.7 ? random.pick(others).id : null } }
    }
    return null
  },
})
