import { defineGame, refuse, z, type Ctx, type PlayerId } from '@urcade/sdk'

const MAX_ROUNDS = 8
const LONGEST = 90

type Written = { truths: [string, string]; lie: string }
type Statement = { id: number; text: string; kind: 'truth' | 'lie' }

type State = {
  round: number
  rounds: number
  /** Authors in the order they play, at most MAX_ROUNDS, chosen at random. */
  authors: PlayerId[]
  /** What each player wrote, in the form they wrote it. */
  written: Record<PlayerId, Written>
  /** The author on screen now, with their statements mixed and their place kept. */
  current: { author: PlayerId; statements: Statement[] } | null
  /** Guesses for the author on screen now: player to statement id. */
  picks: Record<PlayerId, number>
  /** Cumulative counts for the awards: lies found, and people fooled. */
  tally: { found: Record<PlayerId, number>; fooled: Record<PlayerId, number> }
}

function lieId(state: State): number {
  return state.current?.statements.findIndex((s) => s.kind === 'lie') ?? -1
}

/** Puts the next author on screen: their three statements mixed, ids in screen order. */
function startRound(state: State, ctx: Ctx): void {
  const author = state.authors[state.round - 1]!
  const written = state.written[author]!
  const mixed = ctx.random.shuffle([
    { text: written.truths[0], kind: 'truth' as const },
    { text: written.truths[1], kind: 'truth' as const },
    { text: written.lie, kind: 'lie' as const },
  ])
  state.current = { author, statements: mixed.map((s, id) => ({ id, ...s })) }
  state.picks = {}
}

function bump(counts: Record<PlayerId, number>, id: PlayerId): void {
  counts[id] = (counts[id] ?? 0) + 1
}

/** Awards to the leaders, shared by two at most, and nobody with zero. */
function finish(state: State, ctx: Ctx): void {
  const leaders = (counts: Record<PlayerId, number>): PlayerId[] => {
    const most = Math.max(0, ...Object.values(counts))
    const best = Object.keys(counts).filter((id) => counts[id] === most)
    return most > 0 && best.length <= 2 ? best : []
  }
  for (const id of leaders(state.tally.fooled)) ctx.award(id, 'liar')
  for (const id of leaders(state.tally.found)) ctx.award(id, 'detective')
  ctx.finish()
}

export default defineGame({
  id: 'truths',
  name: { en: 'Two Truths and a Lie', bg: 'Две истини и една лъжа' },
  players: [3, 20],

  setup: (): State => ({
    round: 1,
    rounds: MAX_ROUNDS,
    authors: [],
    written: {},
    current: null,
    picks: {},
    tally: { found: {}, fooled: {} },
  }),
  start: 'write',

  phases: {
    /** Everyone writes two truths and a lie about themselves. */
    write: {
      seconds: 120,
      cue: 'write',
      moves: {
        statements: {
          input: z.object({
            truths: z.array(z.string().max(LONGEST)).length(2),
            lie: z.string().max(LONGEST),
          }),
          change: true,
          run(state, { player, input }) {
            const truths = input.truths.map((t) => t.trim()) as [string, string]
            const lie = input.lie.trim()
            if (!truths[0] || !truths[1] || !lie) refuse('empty')
            if (new Set([truths[0], truths[1], lie]).size < 3) refuse('same-twice')
            state.written[player] = { truths, lie }
          },
        },
      },
      end(state, ctx) {
        const authors = ctx.random.shuffle(Object.keys(state.written).sort()).slice(0, MAX_ROUNDS)
        if (authors.length === 0) return ctx.finish()
        state.authors = authors
        state.rounds = authors.length
        state.round = 1
        startRound(state, ctx)
        return 'guess'
      },
    },

    /** One person's three statements, mixed. Everyone else picks the lie. */
    guess: {
      seconds: 40,
      // Time to defend yourself, and to change your mind.
      minSeconds: 20,
      letIn: true,
      cue: 'vote',
      who: (state, info) => info.players.map((p) => p.id).filter((id) => id !== state.current?.author),
      moves: {
        guess: {
          input: z.object({ id: z.int().min(0).max(2) }),
          change: true,
          run(state, { player, input }) {
            if (player === state.current?.author) refuse('your-own')
            if (!state.current?.statements[input.id]) refuse('no-such-answer')
            state.picks[player] = input.id
          },
        },
      },
      end(state, ctx) {
        const author = state.current!.author
        const lie = lieId(state)
        for (const [picker, pick] of Object.entries(state.picks)) {
          if (pick === lie) {
            ctx.score(picker, 2, 'found')
            bump(state.tally.found, picker)
          } else {
            ctx.score(author, 1, 'fooled')
            bump(state.tally.fooled, author)
          }
        }
        return 'reveal'
      },
    },

    /** Which one was the lie, who fell for what, and the scoreboard. */
    reveal: {
      seconds: 12,
      scoreboard: true,
      cue: 'reveal',
      end(state, ctx) {
        if (state.round >= state.rounds) return finish(state, ctx)
        state.round++
        startRound(state, ctx)
        return 'guess'
      },
    },
  },

  /** What this one person may see right now. Nothing else leaves the server. */
  view: (state, { player, phase }) => {
    const current = state.current
    const lie = current ? lieId(state) : -1
    return {
      round: state.round,
      rounds: state.rounds,
      author: current?.author ?? null,
      statements:
        (phase === 'guess' || phase === 'reveal') && current
          ? current.statements.map(({ id, text }) => ({ id, text }))
          : [],
      mine: player ? (state.written[player] ?? null) : null,
      pick: player ? (state.picks[player] ?? null) : null,
      ...(phase === 'reveal' && current ? { lie, picks: state.picks } : {}),
      ...(phase === 'guess' && current && player === current.author ? { lie } : {}),
    }
  },

  /** The same game with everything mixed up that this person doesn't know. Their view has to stay the same. */
  twin(state, { player, phase }, random) {
    if (phase === 'reveal') return state
    const twin = structuredClone(state)
    for (const [id, written] of Object.entries(twin.written)) {
      if (id === player) continue
      // The author on screen is handled by moving the lie below, so their
      // written texts stay consistent with the statements on screen.
      if (phase === 'guess' && twin.current && id === twin.current.author) continue
      twin.written[id] = {
        truths: [`${written.truths[0]}?`, `${written.truths[1]}?`],
        lie: `${written.lie}?`,
      }
    }
    if (phase === 'guess' && twin.current) {
      const current = twin.current
      const lie = current.statements.findIndex((s) => s.kind === 'lie')
      if (player !== current.author && lie >= 0) {
        const target = random.pick(current.statements.map((_, i) => i).filter((i) => i !== lie))
        current.statements[lie]!.kind = 'truth'
        current.statements[target]!.kind = 'lie'
        const written = twin.written[current.author]
        if (written) {
          const truth = written.truths.findIndex((t) => t === current.statements[target]!.text)
          if (truth >= 0) {
            const tmp = written.lie
            written.lie = written.truths[truth]!
            written.truths[truth] = tmp
          }
        }
      }
      for (const [id, pick] of Object.entries(twin.picks)) {
        if (id !== player) twin.picks[id] = (pick + 1) % 3
      }
      if (twin.authors.length > twin.round) {
        twin.authors = [...twin.authors.slice(0, twin.round), ...random.shuffle(twin.authors.slice(twin.round))]
      }
    }
    return twin
  },

  guide: {
    play: `Everyone writes two truths and a lie about themselves. Then, one author at a time, the others look at the author's three statements mixed up and pick the lie. 2 points for finding the lie, 1 point for the author for everyone who picked a true statement. At most ${MAX_ROUNDS} authors, chosen at random. In the view, "statements" are the three on screen, "mine" is what you wrote, "pick" is your guess, and "lie" is the lie's id (only for the author during guess, and for everyone in reveal).`,
    moves: {
      statements: `truths: two true statements about yourself, up to ${LONGEST} characters each. lie: one lie about yourself, up to ${LONGEST} characters. All three must be different and non-empty.`,
      guess: 'id: the number of the statement you think is the lie, 0 to 2. Not your own round: the author may not guess.',
    },
  },

  bot(view, { phase, random, player }) {
    if (phase === 'write') {
      const base = random.int(1, 100000)
      return {
        move: 'statements',
        input: {
          truths: [`I once saw ${base} birds.`, `My favourite number is ${base + 1}.`],
          lie: `I once saw ${base + 2} birds.`,
        },
      }
    }
    if (phase === 'guess' && view.author !== player && view.statements.length > 0) {
      return { move: 'guess', input: { id: random.int(0, view.statements.length - 1) } }
    }
    return null
  },
})
