import { defineGame, z, type PlayerId } from '@urcade/sdk'

type State = {
  round: number
  picks: Record<PlayerId, number>
  winner: PlayerId | null
}

const ROUNDS = 3

/** The highest number that only one player picked. */
export function winnerOf(picks: Record<PlayerId, number>): PlayerId | null {
  const alone = Object.entries(picks).filter(([, n]) => Object.values(picks).filter((m) => m === n).length === 1)
  return alone.sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export default defineGame({
  id: 'highest',
  name: { en: 'Highest', bg: 'Най-високото' },
  players: [2, 20],

  setup: (): State => ({ round: 1, picks: {}, winner: null }),
  start: 'pick',

  phases: {
    pick: {
      seconds: 30,
      cue: 'write',
      letIn: true,
      moves: {
        pick: {
          input: z.object({ n: z.int().min(1).max(10) }),
          run(state, { player, input }) {
            state.picks[player] = input.n
          },
        },
      },
      end(state, ctx) {
        state.winner = winnerOf(state.picks)
        if (state.winner) ctx.score(state.winner, 1, 'highest')
        return 'reveal'
      },
    },
    reveal: {
      seconds: 8,
      scoreboard: true,
      cue: 'reveal',
      end(state, ctx) {
        if (state.round === ROUNDS) return ctx.finish()
        state.round++
        state.picks = {}
        state.winner = null
        return 'pick'
      },
    },
  },

  view: (state, { player, phase }) => ({
    round: state.round,
    rounds: ROUNDS,
    mine: player ? (state.picks[player] ?? null) : null,
    picks: phase === 'reveal' ? state.picks : null,
    winner: state.winner,
  }),

  twin: null,

  guide: {
    play: 'Everyone secretly picks a number from 1 to 10. The highest number that nobody else picked scores a point. 3 rounds. In the view, "mine" is your pick, and "picks" shows all of them once the round is over.',
    moves: { pick: 'Your number for this round.' },
  },

  bot: (_view, { phase, random }) => (phase === 'pick' ? { move: 'pick', input: { n: random.int(1, 10) } } : null),
})
