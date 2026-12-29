import { describe, expect, test } from 'bun:test'
import { defineGame, refuse, z, type Game, type PlayerId } from '@urcade/sdk'
import { checkGame, describeProblem } from '../src/check.ts'
import { Table } from './helpers.ts'

// Small games of kinds that Urcade doesn't have yet. They show that the contract can carry them,
// and they're the recipes in docs/making-a-game.md.

const fine = (game: unknown) => {
  const problem = checkGame(game as Game, { games: 60 })
  return problem && describeProblem((game as Game).id, problem)
}

/** Two at a time, by turns, while the others watch. The winner stays. */
export const duel = defineGame({
  id: 'duel',
  name: { en: 'Duel', bg: 'Дуел' },
  players: [2, 8],
  setup: (ctx): { queue: PlayerId[]; pair: PlayerId[]; turn: number; left: number; wins: Record<PlayerId, number> } => {
    const order = ctx.random.shuffle(ctx.players.map((p) => p.id))
    return { queue: order.slice(2), pair: order.slice(0, 2), turn: 0, left: 7, wins: {} }
  },
  start: 'turn',
  phases: {
    // One phase per turn: whoever takes the last stick loses.
    turn: {
      seconds: 15,
      who: (state) => [state.pair[state.turn]!],
      moves: {
        take: {
          input: z.object({ n: z.int().min(1).max(3) }),
          seenBy: 'all',
          run(state, { input }) {
            if (input.n > state.left) refuse('too-many-sticks')
            state.left -= input.n
          },
        },
      },
      end(state, ctx) {
        if (ctx.moved.length === 0) state.left = Math.max(0, state.left - 1) // too slow: one is taken for you
        if (state.left > 0) {
          state.turn = 1 - state.turn
          return 'turn'
        }
        const [loser, winner] = [state.pair[state.turn]!, state.pair[1 - state.turn]!]
        ctx.score(winner, 1, 'won')
        const next = state.queue.shift()
        if (!next) return ctx.finish()
        state.pair = [winner, next]
        state.turn = 1
        state.left = 7
        void loser
        return 'turn'
      },
    },
  },
  view: (state, { player }) => ({ pair: state.pair, turn: state.pair[state.turn], left: state.left, mine: state.pair[state.turn] === player }),
  twin: null,
  guide: { play: 'Take 1 to 3 sticks. Whoever takes the last one loses.', moves: { take: 'n: how many' } }, bot: (view, { random }) => (view.mine ? { move: 'take', input: { n: random.int(1, Math.min(3, view.left)) } } : null),
})

/** Two teams, one right answer, and the fastest get more. Latecomers join the smaller team. */
export const quiz = defineGame({
  id: 'quiz',
  name: { en: 'Quiz', bg: 'Викторина' },
  players: [2, 20],
  setup: (ctx): { teams: Record<PlayerId, 0 | 1>; round: number; sum: [number, number]; answers: Record<PlayerId, number>; fast?: Record<PlayerId, number> } => ({
    teams: Object.fromEntries(ctx.random.shuffle(ctx.players.map((p) => p.id)).map((id, i) => [id, (i % 2) as 0 | 1])),
    round: 1,
    sum: [ctx.random.int(2, 9), ctx.random.int(2, 9)],
    answers: {},
  }),
  start: 'ask',
  joined(state, player) {
    const size = (team: number) => Object.values(state.teams).filter((t) => t === team).length
    state.teams[player] = size(0) <= size(1) ? 0 : 1
  },
  phases: {
    ask: {
      seconds: 10,
      letIn: true,
      cue: 'start',
      moves: {
        answer: {
          input: z.object({ n: z.int().min(0).max(200) }),
          run(state, { player, input }, ctx) {
            state.answers[player] = input.n
            // The points stay in the state until the end of the phase: `ctx.score` would tell everyone at once.
            if (input.n !== state.sum[0] * state.sum[1]) return
            state.fast = { ...state.fast, [player]: Math.max(1, 10 - Math.floor(ctx.elapsed / 1000)) }
          },
        },
      },
      end(state, ctx) {
        for (const [id, points] of Object.entries(state.fast ?? {})) ctx.score(id, points, 'right')
        return 'answer'
      },
    },
    answer: {
      seconds: 5,
      scoreboard: true,
      cue: 'reveal',
      end(state, ctx) {
        if (state.round++ === 3) {
          const total = (team: number) => Object.entries(state.teams).filter(([, t]) => t === team).length
          return ctx.finish({ winners: Object.keys(state.teams).filter((id) => state.teams[id] === (total(0) >= total(1) ? 0 : 1)) })
        }
        state.sum = [ctx.random.int(2, 9), ctx.random.int(2, 9)]
        state.answers = {}
        state.fast = {}
        return 'ask'
      },
    },
  },
  view: (state, { player, phase }) => ({
    teams: state.teams,
    sum: state.sum,
    mine: player ? (state.answers[player] ?? null) : null,
    right: phase === 'answer' ? state.sum[0] * state.sum[1] : null,
  }),
  twin: null,
  guide: { play: 'Multiply, fast.', moves: { answer: 'n: the product' } }, bot: (view, { phase, random }) => (phase === 'ask' ? { move: 'answer', input: { n: random.next() < 0.6 ? view.sum[0] * view.sum[1] : random.int(4, 81) } } : null),
})

type Stroke = number[]

/** Someone draws a secret word, the others guess. Moves can be as big as a drawing. */
export const draw = defineGame({
  id: 'draw',
  name: { en: 'Draw', bg: 'Рисувай' },
  players: [3, 10],
  setup: (ctx): { order: PlayerId[]; turn: number; word: string; picture: Stroke[]; right: PlayerId[]; tried: PlayerId[] } => ({
    order: ctx.random.shuffle(ctx.players.map((p) => p.id)),
    turn: 0,
    word: ctx.random.pick(['cat', 'house', 'sun', 'fish']),
    picture: [],
    right: [],
    tried: [],
  }),
  start: 'draw',
  phases: {
    draw: {
      seconds: 60,
      who: (state) => [state.order[state.turn]!],
      moves: {
        picture: {
          input: z.object({ strokes: z.array(z.array(z.int().min(0).max(255)).max(400)).max(60) }),
          run: (state, { input }) => void (state.picture = input.strokes),
        },
      },
      end: () => 'guess',
    },
    guess: {
      seconds: 30,
      who: (state, info) => info.players.map((p) => p.id).filter((id) => id !== state.order[state.turn]),
      moves: {
        guess: {
          input: z.object({ word: z.string().max(30) }),
          run(state, { player, input }) {
            state.tried.push(player)
            if (input.word.trim().toLowerCase() === state.word) state.right.push(player)
          },
        },
      },
      end(state, ctx) {
        for (const id of state.right) ctx.score(id, 2, 'guessed')
        if (state.right.length) ctx.score(state.order[state.turn]!, state.right.length, 'drawn')
        return 'show'
      },
    },
    show: {
      seconds: 6,
      scoreboard: true,
      end(state, ctx) {
        if (++state.turn >= state.order.length) return ctx.finish()
        Object.assign(state, { word: ctx.random.pick(['cat', 'house', 'sun', 'fish']), picture: [], right: [], tried: [] })
        return 'draw'
      },
    },
  },
  view: (state, { player, phase }) => {
    const artist = state.order[Math.min(state.turn, state.order.length - 1)]!
    return {
      artist,
      word: player === artist || phase === 'show' ? state.word : null,
      picture: phase === 'draw' ? [] : state.picture,
      right: phase === 'show' ? state.right : [],
    }
  },
  twin(state, { player, phase }, random) {
    if (phase === 'show') return state
    const twin = structuredClone(state)
    if (player !== state.order[state.turn]) twin.word = random.pick(['cat', 'house', 'sun', 'fish'].filter((w) => w !== state.word))
    if (phase === 'draw') twin.picture = [[random.int(0, 255), 1]]
    twin.right = twin.right.filter(() => false)
    return twin
  },
  guide: { play: 'Draw the word, or guess it.', moves: { picture: 'strokes', guess: 'word' } }, bot(view, { phase, player, random }) {
    if (phase === 'draw' && player === view.artist) {
      return { move: 'picture', input: { strokes: Array.from({ length: random.int(1, 5) }, () => Array.from({ length: 2 * random.int(2, 20) }, () => random.int(0, 255))) } }
    }
    return phase === 'guess' && player !== view.artist ? { move: 'guess', input: { word: random.pick(['cat', 'house', 'sun', 'fish']) } } : null
  },
})

describe('other kinds of games fit the contract', () => {
  test('a duel by turns, while the others watch', () => expect(fine(duel)).toBeNull())
  test('a quiz in teams, where speed counts and latecomers join', () => expect(fine(quiz)).toBeNull())
  test('a drawing game', () => expect(fine(draw)).toBeNull())
})

test('only the one whose turn it is may move', () => {
  const t = new Table({ duel }).join('a', 'b', 'c').start('duel')
  const { turn, pair } = t.view('a').play!.view as { turn: string; pair: string[] }
  const device = (id: string) => t.room.seats.find((s) => s.id === id)!.device!
  const other = pair.find((id) => id !== turn)!
  expect(t.move(device(other), 'take', { n: 1 }).refused).toBe('not-you')
  expect(t.move(device(turn), 'take', { n: 1 }).refused).toBeUndefined()
  expect((t.view('a').play!.view as { turn: string }).turn).toBe(other)
})

test('fast answers are worth more', () => {
  const t = new Table({ quiz }).join('a', 'b').start('quiz')
  const { sum } = t.view('a').play!.view as { sum: [number, number] }
  t.now += 500
  t.move('a', 'answer', { n: sum[0] * sum[1] })
  t.now += 6000
  t.move('b', 'answer', { n: sum[0] * sum[1] })
  expect(t.view('a').play!.board!.map((r) => r.points)).toEqual([10, 4])
})
