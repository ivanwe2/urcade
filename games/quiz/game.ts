import { defineGame, inLanguage, refuse, z, type Ctx, type Info, type PlayerId } from '@urcade/sdk'
import { linePrompt } from './host.ts'
import { lineFor } from './lines.ts'
import { bank, numbers, pictures } from './questions/index.ts'
import { topics, type Level, type Photo, type Question, type Topic } from './questions/types.ts'
import { choiceOf, hasRoom, middleOf, pointsForNumber, smallest, stakeOf, teamCount, type Bet } from './team.ts'

export type Stage = 'warmup' | 'topic' | 'close' | 'number' | 'final'
const STAGES: readonly Stage[] = ['warmup', 'topic', 'close', 'number', 'final']
const OFFERED = 4
const MOST = 9_999_999

/** The questions of each stage, as levels. */
const LEVELS: Record<string, Record<string, Record<Exclude<Stage, 'number'>, Level[]>>> = {
  normal: {
    light: { warmup: [1, 1, 1, 1, 1], topic: [1, 1, 1, 2, 2, 2], close: [1, 1, 2], final: [2] },
    normal: { warmup: [1, 1, 1, 2, 2], topic: [1, 1, 2, 2, 3, 3], close: [1, 2, 3], final: [3] },
    hard: { warmup: [1, 2, 2, 2, 2], topic: [2, 2, 2, 3, 3, 3], close: [2, 2, 3], final: [3] },
  },
  short: {
    light: { warmup: [1, 1, 1], topic: [1, 1, 2], close: [1, 1], final: [2] },
    normal: { warmup: [1, 1, 2], topic: [1, 2, 3], close: [1, 2], final: [3] },
    hard: { warmup: [1, 2, 2], topic: [2, 3, 3], close: [2, 3], final: [3] },
  },
}
const NUMBERS: Record<string, number> = { normal: 3, short: 2 }

type Current = {
  topic: Topic | null
  /** null for a number. */
  level: Level | null
  ask: string
  options: string[]
  /** The place of the right answer, or the number. */
  right: number
  unit: string | null
  note: string | null
  /** Only for a close-up. Missing in a room saved before there were any. */
  photo?: Photo | null
}

export type Outcome = { said: number | null; right: boolean; gained: number }

type State = {
  /** How many teams there are. */
  size: number
  teams: Record<PlayerId, number>
  /** Whose turn it is to be captain, in this order. */
  order: PlayerId[]
  points: number[]
  /** 1 to 5, and the question in it. 0 before the first. */
  stage: number
  no: number
  offered: Topic[]
  topic: Topic | null
  /** Topics the warm-up has had. */
  had: Topic[]
  current: Current | null
  /** Whatever is chosen right now: a topic, an answer, a number or a bet. Always a number, so all of them are counted the same way. */
  votes: Record<PlayerId, number>
  /** What each team has bet, once that's settled. */
  stakes: number[] | null
  outcome: Outcome[] | null
  tally: { right: Record<PlayerId, number>; unheard: Record<PlayerId, number>; closest: Record<PlayerId, number> }
  /** This stage, for the AI host. */
  moments: Moment[]
  /** What the host says next, and what was said already. */
  line: string | null
  lines: string[]
}

export type Moment = { question: string; answer: string; teams: { team: number; said: string | null; right: boolean }[]; knewBetter: PlayerId[] }

const BETS: readonly Bet[] = ['none', 'half', 'all']

const everyTeam = <T>(state: State, make: (team: number) => T): T[] => Array.from({ length: state.size }, (_, team) => make(team))
const membersOf = (state: State, team: number) => state.order.filter((id) => state.teams[id] === team)
const sizesOf = (state: State, without?: PlayerId) => everyTeam(state, (team) => membersOf(state, team).filter((id) => id !== without).length)
const kindOf = (state: State): Stage => STAGES[Math.max(0, state.stage - 1)]!
const bump = (counts: Record<PlayerId, number>, id: PlayerId) => {
  counts[id] = (counts[id] ?? 0) + 1
}

/** Somebody else in every stage, and never somebody who has left. */
function captainOf(state: State, team: number, info: Pick<Info, 'present'>): PlayerId | null {
  const here = membersOf(state, team).filter((id) => info.present.includes(id))
  return here[Math.max(0, state.stage - 1) % Math.max(1, here.length)] ?? null
}

const levelsOf = (info: Info) => (LEVELS[info.options.length!] ?? LEVELS.normal!)[info.options.level!] ?? LEVELS.normal!.normal!

function questionsIn(state: State, info: Info): number {
  const kind = kindOf(state)
  return kind === 'number' ? (NUMBERS[info.options.length!] ?? 3) : levelsOf(info)[kind].length
}

/** One that hasn't come up on this server, or the one that's longest ago. */
function take<Q extends { id: string }>(ctx: Pick<Ctx, 'random' | 'used' | 'use'>, questions: readonly Q[]): Q {
  const { used } = ctx
  const fresh = questions.filter((q) => !used.includes(q.id))
  const q = fresh.length > 0 ? ctx.random.pick(fresh) : [...questions].sort((a, b) => used.indexOf(a.id) - used.indexOf(b.id))[0]!
  ctx.use(q.id)
  return q
}

function takeFrom(ctx: Ctx, from: readonly Topic[], level: Level): { topic: Topic; q: Question } {
  const { used } = ctx
  const of = (topic: Topic) => bank[topic].filter((q) => q.level === level)
  const fresh = from.filter((topic) => of(topic).some((q) => !used.includes(q.id)))
  const topic = ctx.random.pick(fresh.length > 0 ? fresh : from)
  return { topic, q: take(ctx, of(topic)) }
}

function put(state: State, ctx: Ctx, q: Omit<Question, 'wiki'>, topic: Topic | null, photo: Photo | null): void {
  const options = ctx.random.shuffle([q.right, ...q.wrong])
  state.current = { topic, level: q.level, ask: q.ask, options, right: options.indexOf(q.right), unit: null, note: q.note ?? null, photo }
}

function setQuestion(state: State, ctx: Ctx, from: readonly Topic[], level: Level): Topic {
  const { topic, q } = takeFrom(ctx, from, level)
  put(state, ctx, q, topic, null)
  return topic
}

function setCloseUp(state: State, ctx: Ctx, level: Level): void {
  const q = take(ctx, pictures.filter((p) => p.level === level))
  put(state, ctx, q, null, q.photo)
}

function assign(state: State, player: PlayerId): void {
  if (!state.order.includes(player)) state.order.push(player)
  state.teams[player] ??= smallest(sizesOf(state))
}

/** What most of a team chose. A tie that the captain can't break is drawn. */
function decide(state: State, team: number, ctx: Ctx): number | null {
  const { choice, tied } = choiceOf(membersOf(state, team), state.votes, captainOf(state, team, ctx))
  return choice ?? (tied.length > 0 ? ctx.random.pick(tied) : null)
}

const guessesOf = (state: State, team: number) => membersOf(state, team).flatMap((id) => state.votes[id] ?? [])

function remember(state: State, said: (outcome: Outcome) => string | null, knewBetter: PlayerId[]): void {
  const { ask, right, options, level, photo } = state.current!
  state.moments.push({
    question: photo ? `${ask} (a close-up of a photo)` : ask,
    answer: level === null ? String(right) : options[right]!,
    teams: state.outcome!.map((o, team) => ({ team, said: said(o), right: o.right })),
    knewBetter,
  })
}

/** After a question: the next one, the next stage, or the end. */
function goOn(state: State, ctx: Ctx): string | void {
  state.outcome = null
  if (state.no < questionsIn(state, ctx)) {
    state.no++
    return kindOf(state) === 'number' ? 'guess' : 'ask'
  }
  if (state.stage < STAGES.length) {
    state.stage++
    state.no = 1
    state.moments = []
    return 'stage'
  }
  return finish(state, ctx)
}

function finish(state: State, ctx: Ctx): void {
  const leaders = (counts: Record<PlayerId, number>) => {
    const most = Math.max(0, ...Object.values(counts))
    const best = Object.keys(counts).filter((id) => counts[id] === most)
    return most > 0 && best.length <= 2 ? best : []
  }
  for (const id of leaders(state.tally.right)) ctx.award(id, 'brain')
  for (const id of leaders(state.tally.unheard)) ctx.award(id, 'unheard')
  for (const id of leaders(state.tally.closest)) ctx.award(id, 'eye')
  if (state.line) ctx.say(state.line)
  const most = Math.max(...state.points)
  ctx.finish({ winners: ctx.players.map((p) => p.id).filter((id) => state.points[state.teams[id] ?? -1] === most) })
}

/** The host says something between the stages and at the end. It's asked while everyone looks at the answer. */
function askForLine(state: State, ctx: Ctx): void {
  state.line = null
  if (state.no < questionsIn(state, ctx)) return
  const last = state.stage === STAGES.length
  const name = (id: PlayerId) => ctx.players.find((p) => p.id === id)?.name ?? ''
  const teamName = (team: number) => teamNames[ctx.lang][team]!
  ctx.ask('line', {
    system: linePrompt(ctx.lang, last),
    input: {
      teams: everyTeam(state, (team) => ({ name: teamName(team), points: state.points[team], people: membersOf(state, team).map(name) })),
      questions: state.moments.map((m) => ({
        question: m.question,
        answer: m.answer,
        teams: m.teams.map((t) => ({ team: teamName(t.team), said: t.said, right: t.right })),
        rightButOutvoted: m.knewBetter.map(name),
      })),
      before: state.lines,
    },
    seconds: last ? 12 : 9,
    tag: String(state.stage),
    fallback: {
      line: lineFor(ctx, {
        last,
        points: state.points,
        team: teamName,
        unheard: [...new Set(state.moments.flatMap((m) => m.knewBetter))].map(name),
        said: state.lines,
      }),
    },
  })
}

/** Also on the phones, from `text.ts`. Here they're for the AI host, in the language of the room. */
const teamNames = { bg: ['Лисиците', 'Мечките', 'Совите', 'Вълците'], en: ['The foxes', 'The bears', 'The owls', 'The wolves'] }

export default defineGame({
  id: 'quiz',
  name: { en: 'Team Quiz', bg: 'Отборен куиз' },
  players: [4, 24],
  options: {
    level: {
      name: { en: 'How hard', bg: 'Трудност' },
      values: { light: { en: 'Lighter', bg: 'По-лека' }, normal: { en: 'Normal', bg: 'Нормална' }, hard: { en: 'Harder', bg: 'По-тежка' } },
      default: 'normal',
    },
    length: {
      name: { en: 'Length', bg: 'Дължина' },
      values: { normal: { en: 'Normal', bg: 'Нормална' }, short: { en: 'Short', bg: 'Кратка' } },
      default: 'normal',
    },
    teams: {
      name: { en: 'Teams', bg: 'Отбори' },
      values: { auto: { en: 'By number of people', bg: 'Според хората' }, '2': { en: '2', bg: '2' }, '3': { en: '3', bg: '3' }, '4': { en: '4', bg: '4' } },
      default: 'auto',
    },
    mix: {
      name: { en: 'Who with whom', bg: 'Кой с кого' },
      values: { pick: { en: 'Everyone picks', bg: 'Всеки си избира' }, shuffle: { en: 'Shuffle us', bg: 'Разбъркай ни' } },
      default: 'pick',
    },
  },

  setup(ctx): State {
    const order = ctx.random.shuffle(ctx.players.map((p) => p.id))
    const size = teamCount(order.length, ctx.options.teams ?? 'auto')
    return {
      size,
      teams: ctx.options.mix === 'shuffle' ? Object.fromEntries(order.map((id, i) => [id, i % size])) : {},
      order,
      points: Array.from({ length: size }, () => 0),
      stage: 0,
      no: 0,
      offered: [],
      topic: null,
      had: [],
      current: null,
      votes: {},
      stakes: null,
      outcome: null,
      tally: { right: {}, unheard: {}, closest: {} },
      moments: [],
      line: null,
      lines: [],
    }
  },
  start: 'teams',

  phases: {
    /** Pick a team. After a shuffle it's only for finding each other. */
    teams: {
      seconds: (_state, info) => (info.options.mix === 'shuffle' ? 10 : 30),
      minSeconds: 8,
      cue: 'start',
      who: (_state, info) => (info.options.mix === 'shuffle' ? [] : info.players.map((p) => p.id)),
      done: (_state, info) => info.options.mix !== 'shuffle' && info.present.every((id) => info.moved.includes(id)),
      moves: {
        join: {
          input: z.object({ team: z.int().min(0).max(3) }),
          change: true,
          seenBy: 'all',
          run(state, { player, input }, ctx) {
            if (input.team >= state.size) refuse('no-such-team')
            if (!hasRoom(sizesOf(state, player), input.team, ctx.players.length)) refuse('team-full')
            state.teams[player] = input.team
          },
        },
      },
      end(state, ctx) {
        // Those who are here first, so people who have left don't take the better places.
        for (const id of [...state.order].sort((a, b) => Number(ctx.present.includes(b)) - Number(ctx.present.includes(a)))) assign(state, id)
        state.stage = 1
        state.no = 1
        return 'stage'
      },
    },

    /** What comes now, and who the captains are. */
    stage: {
      seconds: 8,
      letIn: true,
      cue: 'scores',
      start(state, ctx) {
        ctx.say(state.line)
        if (state.line) state.lines.push(state.line)
        state.line = null
        state.current = null
      },
      end(state, ctx) {
        ctx.say(null)
        return { warmup: 'ask', topic: 'topic', close: 'ask', number: 'guess', final: 'bet' }[kindOf(state)]
      },
    },

    /** Everybody votes, not team against team: the topic is for all. */
    topic: {
      seconds: 20,
      cue: 'vote',
      start(state, ctx) {
        state.votes = {}
        state.offered = ctx.random.shuffle([...topics]).slice(0, OFFERED)
      },
      moves: {
        topic: {
          input: z.object({ n: z.int().min(0).max(OFFERED - 1) }),
          change: true,
          seenBy: 'all',
          run(state, { player, input }) {
            state.votes[player] = input.n
          },
        },
      },
      end(state, ctx) {
        const { choice, tied } = choiceOf(state.order, state.votes, null)
        state.topic = state.offered[choice ?? ctx.random.pick(tied.length > 0 ? tied : state.offered.map((_, i) => i))]!
        return 'ask'
      },
    },

    ask: {
      seconds: (state) => (state.stage === STAGES.length ? 60 : state.current?.level === 1 ? 35 : 45),
      minSeconds: 5,
      cue: 'write',
      start(state, ctx) {
        state.votes = {}
        const kind = kindOf(state)
        if (kind === 'final') return // it was chosen before the bets
        const level = levelsOf(ctx)[kind === 'number' ? 'warmup' : kind][state.no - 1]!
        if (kind === 'close') setCloseUp(state, ctx, level)
        else if (kind === 'topic') setQuestion(state, ctx, [state.topic!], level)
        else state.had.push(setQuestion(state, ctx, topics.filter((t) => !state.had.includes(t)), level))
      },
      moves: {
        answer: {
          input: z.object({ n: z.int().min(0).max(3) }),
          change: true,
          seenBy: (state, player) => membersOf(state, state.teams[player] ?? -1),
          run(state, { player, input }) {
            state.votes[player] = input.n
          },
        },
      },
      // Early only when nobody has anything left to argue about.
      done: (state, info) =>
        everyTeam(state, (team) => membersOf(state, team).filter((id) => info.present.includes(id))).every(
          (here) => here.every((id) => state.votes[id] !== undefined && state.votes[id] === state.votes[here[0]!]),
        ),
      end(state, ctx) {
        const { right, level } = state.current!
        state.outcome = everyTeam(state, (team) => {
          const said = decide(state, team, ctx)
          const good = said === right
          const stake = state.stakes?.[team] ?? null
          return { said, right: good, gained: stake === null ? (good ? level! : 0) : good ? stake : -Math.min(stake, state.points[team]!) }
        })
        state.outcome.forEach((o, team) => (state.points[team]! += o.gained))
        const knewBetter: PlayerId[] = []
        for (const id of state.order) {
          if (state.votes[id] !== right) continue
          ctx.score(id, 1, 'right')
          bump(state.tally.right, id)
          if (state.outcome[state.teams[id]!]!.right) continue
          bump(state.tally.unheard, id)
          knewBetter.push(id)
        }
        remember(state, (o) => (o.said === null ? null : state.current!.options[o.said]!), knewBetter)
        return 'reveal'
      },
    },

    /** A number. The middle guess of each team counts. */
    guess: {
      seconds: 45,
      cue: 'write',
      start(state, ctx) {
        state.votes = {}
        const q = take(ctx, numbers)
        state.current = { topic: null, level: null, ask: q.ask, options: [], right: q.answer, unit: q.unit ?? null, note: q.note ?? null }
      },
      moves: {
        guess: {
          input: z.object({ n: z.int().min(0).max(MOST) }),
          change: true,
          seenBy: (state, player) => membersOf(state, state.teams[player] ?? -1),
          run(state, { player, input }) {
            state.votes[player] = input.n
          },
        },
      },
      end(state, ctx) {
        const { right } = state.current!
        const said = everyTeam(state, (team) => middleOf(guessesOf(state, team)))
        const gained = pointsForNumber(said, right)
        state.outcome = said.map((n, team) => ({ said: n, right: gained[team] === 3, gained: gained[team]! }))
        state.outcome.forEach((o, team) => (state.points[team]! += o.gained))
        const off = (id: PlayerId) => Math.abs(state.votes[id]! - right)
        const guessed = state.order.filter((id) => state.votes[id] !== undefined)
        const best = Math.min(...guessed.map(off))
        for (const id of guessed) {
          if (off(id) !== best) continue
          ctx.score(id, 1, 'closest')
          bump(state.tally.closest, id)
        }
        remember(state, (o) => (o.said === null ? null : String(o.said)), [])
        return 'reveal'
      },
    },

    /** They see the topic, not the question. */
    bet: {
      seconds: 25,
      cue: 'vote',
      start(state, ctx) {
        state.votes = {}
        setQuestion(state, ctx, topics.filter((t) => t !== state.topic), levelsOf(ctx).final[0]!)
      },
      moves: {
        bet: {
          input: z.object({ n: z.int().min(0).max(2) }),
          change: true,
          seenBy: (state, player) => membersOf(state, state.teams[player] ?? -1),
          run(state, { player, input }) {
            state.votes[player] = input.n
          },
        },
      },
      end(state, ctx) {
        state.stakes = everyTeam(state, (team) => {
          const bet = decide(state, team, ctx)
          return stakeOf(state.points[team]!, bet === null ? null : BETS[bet]!)
        })
        return 'ask'
      },
    },

    reveal: {
      seconds: (state) => (state.stage === STAGES.length ? 15 : 11),
      cue: 'reveal',
      start: (state, ctx) => askForLine(state, ctx),
      end: (state, ctx) => goOn(state, ctx),
    },
  },

  asks: {
    line: {
      shape: z.object({ line: z.string() }),
      check: (_state, { line }, { lang }) => line.trim().length > 0 && line.length <= 300 && inLanguage(line, lang),
      run(state, { data, tag }) {
        // Too late is too late: a joke about the last stage doesn't fit into the next question.
        if (tag === String(state.stage)) state.line = data.line.trim()
      },
    },
  },

  view(state, info) {
    const { player, phase } = info
    const mine = player === null ? null : (state.teams[player] ?? null)
    const { current } = state
    const open = phase === 'reveal'
    // A topic and a team are chosen in front of everybody, the rest only in front of the own team.
    const mayKnow = (id: PlayerId) => open || phase === 'topic' || (mine !== null && state.teams[id] === mine)
    const ours = mine === null ? null : membersOf(state, mine)
    const leading =
      ours === null || open ? null : phase === 'guess' ? middleOf(guessesOf(state, mine!)) : phase === 'ask' || phase === 'bet' ? choiceOf(ours, state.votes, captainOf(state, mine!, info)).choice : null
    return {
      stage: state.stage,
      kind: kindOf(state),
      no: state.no,
      of: questionsIn(state, info),
      teams: everyTeam(state, (team) => ({
        points: state.points[team]!,
        people: membersOf(state, team),
        captain: state.stage === 0 ? null : captainOf(state, team, info),
        full: phase === 'teams' && info.options.mix !== 'shuffle' && player !== null && !hasRoom(sizesOf(state, player), team, info.players.length),
        stake: phase === 'bet' ? null : (state.stakes?.[team] ?? null),
      })),
      mine,
      offered: phase === 'topic' ? state.offered : [],
      topic: phase === 'bet' || phase === 'ask' || open ? (current?.topic ?? null) : null,
      level: phase === 'bet' || phase === 'ask' || open ? (current?.level ?? null) : null,
      question: current && (phase === 'ask' || phase === 'guess' || open) ? { ask: current.ask, options: current.options, unit: current.unit } : null,
      photo: current?.photo && (phase === 'ask' || open) ? (open ? current.photo : { piece: current.photo.piece }) : null,
      votes: Object.fromEntries(Object.entries(state.votes).filter(([id]) => mayKnow(id))),
      leading,
      /** What this team can bet: nothing, half, all. */
      bets: phase === 'bet' && mine !== null ? BETS.map((b) => stakeOf(state.points[mine]!, b)) : null,
      ...(open && current ? { right: current.right, note: current.note, outcome: state.outcome } : {}),
    }
  },

  twin(state, { player, phase }, random) {
    if (phase !== 'ask' && phase !== 'guess' && phase !== 'bet') return state
    const twin = structuredClone(state)
    const mine = player === null ? null : (state.teams[player] ?? null)
    const current = twin.current!
    if (phase === 'guess') current.right += random.int(1, 500)
    else current.right = (current.right + random.int(1, 3)) % 4
    if (current.photo) current.photo = { ...current.photo, whole: 'something-else', at: { x: random.next() / 2, y: 0, size: 0.5 } }
    current.note = current.note === null ? 'Something else' : `${current.note}!`
    if (phase === 'bet') {
      current.ask += '?'
      current.options = random.shuffle(current.options).map((o) => `${o}!`)
    }
    const most = phase === 'guess' ? 1000 : phase === 'ask' ? 3 : 2
    for (const id of Object.keys(twin.votes)) if (mine === null || state.teams[id] !== mine) twin.votes[id] = random.int(0, most)
    return twin
  },

  // Somebody who came late, or who was away while the teams were made.
  joined: (state, player) => assign(state, player),
  back(state, player) {
    if (state.stage > 0) assign(state, player)
  },

  guide: {
    play: `A quiz in teams. Everyone answers for themselves, and what most of a team chose is the team's answer. With a tie it's the captain's. "mine" is the number of your team in "teams", "votes" are your teammates' choices, and "leading" is what your team would say right now. You may change your answer until the phase ends, so look at your team's votes and agree. Stages: 1 warm-up, 2 one topic everyone votes for, 3 close-ups of photos, 4 numbers (the middle guess of a team counts, the closest team wins), 5 one hard question with a bet. You can't see the photos ("photo" is only the name of a file), so go with your teammates there, or with the likeliest answer.`,
    moves: {
      join: 'team: the number of the team you want, from 0. Not one that is full.',
      topic: 'n: the place of the topic in "offered", from 0.',
      answer: 'n: the place of your answer in "question.options", from 0.',
      guess: 'n: your guess, a whole number in the unit of the question.',
      bet: 'n: 0 bets nothing, 1 half of your points, 2 all of them. "bets" has the amounts.',
    },
  },

  bot(view, { phase, random }) {
    // Most follow their team, or hardly any team would ever agree.
    const follow = view.leading !== null && random.next() < 0.6
    if (phase === 'teams') {
      const free = view.teams.flatMap((t, team) => (t.full ? [] : [team]))
      return free.length > 0 ? { move: 'join', input: { team: random.pick(free) } } : null
    }
    if (phase === 'topic') return { move: 'topic', input: { n: random.int(0, view.offered.length - 1) } }
    if (phase === 'ask') return { move: 'answer', input: { n: follow ? view.leading! : random.int(0, 3) } }
    if (phase === 'guess') return { move: 'guess', input: { n: random.int(1, 2000) } }
    if (phase === 'bet') return { move: 'bet', input: { n: follow ? view.leading! : random.int(0, 2) } }
    return null
  },
})
