import { defineGame, refuse, z, type PlayerId } from '@urcade/sdk'
import { questions } from './text.ts'

const ROUNDS = 3
const LONGEST = 80

type State = {
  round: number
  /** Numbers of the questions, in the order they're played. */
  order: number[]
  answers: Record<PlayerId, string>
  /** The answers as they're shown: mixed, so the order says nothing about who wrote them. */
  shown: { id: number; by: PlayerId; text: string }[]
  votes: Record<PlayerId, number>
}

export default defineGame({
  id: 'truths',
  name: { en: "Two Truths and a Lie", bg: "Две истини и една лъжа" },
  players: [3, 20],

  setup: (ctx): State => ({
    round: 1,
    order: ctx.random.shuffle(questions.en.map((_, i) => i)).slice(0, ROUNDS),
    answers: {},
    shown: [],
    votes: {},
  }),
  start: 'write',

  phases: {
    /** Everyone answers in secret. */
    write: {
      seconds: 60,
      letIn: true,
      cue: 'write',
      moves: {
        answer: {
          input: z.object({ text: z.string().max(LONGEST) }),
          run(state, { player, input }) {
            const text = input.text.trim()
            if (!text) refuse('empty')
            state.answers[player] = text
          },
        },
      },
      end(state, ctx) {
        const authors = ctx.random.shuffle(Object.keys(state.answers).sort())
        state.shown = authors.map((by, id) => ({ id, by, text: state.answers[by]! }))
        return state.shown.length >= 2 ? 'vote' : 'reveal'
      },
    },

    /** Everyone picks the best one, but not their own. */
    vote: {
      seconds: 30,
      cue: 'vote',
      moves: {
        vote: {
          input: z.object({ id: z.int() }),
          run(state, { player, input }) {
            const answer = state.shown[input.id]
            if (!answer) refuse('no-such-answer')
            if (answer.by === player) refuse('your-own')
            state.votes[player] = input.id
          },
        },
      },
      end(state, ctx) {
        for (const id of Object.values(state.votes)) ctx.score(state.shown[id]!.by, 1, 'vote')
        return 'reveal'
      },
    },

    /** Who wrote what. */
    reveal: {
      seconds: 10,
      scoreboard: true,
      cue: 'reveal',
      end(state, ctx) {
        if (state.round === ROUNDS) return ctx.finish()
        state.round++
        state.answers = {}
        state.shown = []
        state.votes = {}
        return 'write'
      },
    },
  },

  /** What this one person may see right now. Nothing else leaves the server. */
  view: (state, { player, phase, lang }) => ({
    round: state.round,
    rounds: ROUNDS,
    question: questions[lang][state.order[state.round - 1]!]!,
    mine: player ? (state.answers[player] ?? null) : null,
    answers: state.shown.map(({ id, by, text }) => ({
      id,
      text,
      mine: by === player,
      ...(phase === 'reveal' ? { by, votes: Object.values(state.votes).filter((v) => v === id).length } : {}),
    })),
    vote: player ? (state.votes[player] ?? null) : null,
  }),

  /** The same game with everything mixed up that this person doesn't know. Their view has to stay the same. */
  twin(state, { player, phase }, random) {
    if (phase === 'reveal') return state
    const twin = structuredClone(state)
    for (const id of Object.keys(twin.answers)) if (id !== player) twin.answers[id] += '?'
    const others = twin.shown.filter((a) => a.by !== player)
    const authors = random.shuffle(others.map((a) => a.by))
    others.forEach((a, i) => (a.by = authors[i]!))
    for (const id of Object.keys(twin.votes)) if (id !== player) delete twin.votes[id]
    return twin
  },

  guide: {
    play: `Everyone answers the same question, then votes for the best answer. A point for every vote. ${ROUNDS} rounds. In the view, "question" is the question and "answers" are what the others wrote.`,
    moves: {
      answer: `text: your answer, up to ${LONGEST} characters. Short and funny wins.`,
      vote: 'id: the best answer. Not one with mine = true.',
    },
  },

  bot(view, { phase, random }) {
    if (phase === 'write') return { move: 'answer', input: { text: random.pick(['no idea', 'ask my cousin', 'on a Tuesday', 'twice']) } }
    const others = view.answers.filter((a) => !a.mine)
    return phase === 'vote' && others.length ? { move: 'vote', input: { id: random.pick(others).id } } : null
  },
})
