import { describe, expect, test } from 'bun:test'
import { defineGame, z, type Game, type PlayerId } from '@urcade/sdk'
import { checkGame, type CheckName } from '../src/check.ts'

type State = { roles: Record<PlayerId, string>; picks: Record<PlayerId, number>; round: number; extra?: unknown }

const pickInput = z.object({ n: z.int().min(1).max(5) })

/** A good small game with a dealt secret and a secret move. Every test below breaks one thing in it. */
function good() {
  return defineGame({
    id: 'good',
    name: { en: 'Good', bg: 'Добра' },
    players: [2, 7],
    setup: (ctx): State => {
      const roles = ctx.random.shuffle(ctx.players.map((_, i) => (i === 0 ? 'wolf' : 'sheep')))
      return { roles: Object.fromEntries(ctx.players.map((p, i) => [p.id, roles[i]!])), picks: {}, round: 1 }
    },
    start: 'pick',
    phases: {
      pick: {
        seconds: 20,
        moves: {
          pick: {
            input: pickInput,
            run(state, { player, input }, ctx) {
              if (state.round === 1) ctx.ask('word', { system: 'x', input: {}, seconds: 5, fallback: { word: 'spare' } })
              state.picks[player] = input.n
            },
          },
        },
        end(state, ctx) {
          for (const [id, n] of Object.entries(state.picks)) ctx.score(id, n, 'n')
          return 'show'
        },
      },
      show: {
        seconds: 5,
        end(state, ctx) {
          if (state.round++ === 2) return ctx.finish()
          state.picks = {}
          return 'pick'
        },
      },
    },
    asks: { word: { shape: z.object({ word: z.string() }), run() {} } },
    view: (state, { player, phase }): Record<string, unknown> => ({
      role: player ? state.roles[player] : null,
      mine: player ? (state.picks[player] ?? null) : null,
      picks: phase === 'show' ? state.picks : null,
    }),
    twin: (state, { player }, random) => {
      const others = Object.keys(state.roles).filter((id) => id !== player)
      const roles = random.shuffle(others.map((id) => state.roles[id]!))
      return { ...state, roles: { ...state.roles, ...Object.fromEntries(others.map((id, i) => [id, roles[i]!])) } }
    },
    guide: { play: 'Pick a number.', moves: { pick: 'n' } }, bot: (_view, { phase, random }) => (phase === 'pick' ? { move: 'pick', input: { n: random.int(1, 5) } } : null),
  })
}

type Good = ReturnType<typeof good>

const caught = (name: CheckName, breakIt: (g: Good) => void, words: string | RegExp = '') => {
  test(name + (words ? `: ${words}` : ''), () => {
    const g = good()
    breakIt(g)
    const problem = checkGame(g as Game, { games: 40 })
    expect(problem?.check).toBe(name)
    expect(problem!.message).toMatch(words)
    expect(problem!.hint.length).toBeGreaterThan(10)
    expect(problem!.where.seed).toBeNumber()
  })
}

test('a good game passes', () => {
  expect(checkGame(good() as Game, { games: 100 })).toBeNull()
})

describe('catches', () => {
  let counter = 0
  caught('clock-or-random', (g) => { g.setup = () => ({ roles: {}, picks: {}, round: Math.random() }) }, /Math\.random/)
  caught('clock-or-random', (g) => { g.phases.show.end = () => (Date.now() > 0 ? 'pick' : 'pick') }, /Date\.now/)
  caught('clock-or-random', (g) => { g.phases.show.end = () => (new Date() ? 'pick' : 'pick') }, /new Date/)
  caught('crash', (g) => { g.phases.pick.end = () => { throw new Error('boom') } }, /boom/)
  caught('crash', (g) => {
    const { setup } = g
    g.setup = (ctx) => { if (ctx.players.length === 7) throw new Error('seven'); return setup(ctx) }
  }, /seven/)
  caught('crash', (g) => { g.left = () => { throw new Error('left') } }, /left/)
  caught('crash', (g) => { g.phases.pick.letIn = true; g.joined = () => { throw new Error('no chair') } }, /no chair/)
  caught('never-ends', (g) => { g.phases.show.end = () => 'pick' })
  caught('plain-json', (g) => { g.phases.show.start = (state) => { state.extra = new Map() } }, /state\.extra/)
  caught('plain-json', (g) => { const { view } = g; g.view = (s, v) => ({ ...view(s, v), oops: undefined }) }, /view\.oops/)
  caught('same-seed', (g) => { const { setup } = g; g.setup = (ctx) => ({ ...setup(ctx), extra: counter++ }) })
  caught('reading-changes-state', (g) => { const { view } = g; g.view = (s, v) => { s.round += 0.5; return view(s, v) } }, /view/)
  caught('secret-move', (g) => { const { view } = g; g.view = (s, v) => ({ ...view(s, v), sum: Object.values(s.picks).reduce((a, b) => a + b, 0) }) }, /view\.sum/)
  caught('dealt-secret', (g) => { const { view } = g; g.view = (s, v) => ({ ...view(s, v), roles: s.roles }) }, /view\.roles/)
  caught('twin-is-the-same', (g) => { g.twin = (s) => s })
  caught('model-off', (g) => { g.asks!.word.run = (_s, { live }) => { if (!live) throw new Error('needs the model') } }, /needs the model/)
  caught('guide', (g) => { g.guide = { play: 'x', moves: {} } }, /"pick"/)
  caught('options', (g) => { g.options = { speed: { name: { en: 'Speed', bg: 'Скорост' }, values: { a: { en: 'A', bg: 'А' } }, default: 'b' } } }, /speed/)
  caught('bot', (g) => { g.bot = () => ({ move: 'pick', input: { n: 99 } }) }, /bad-input/)
  caught('bot', (g) => { g.bot = () => null }, /ever did "pick"/)
  caught('model-off', (g) => { g.asks!.word.run = (_s, { live }) => { if (!live) throw new Error('only live') } }, /fallback of "word"/)
  caught('bad-input', (g) => {
    ;(g.phases.pick.moves!.pick as { input: unknown }).input = z.any()
    g.phases.pick.moves!.pick.run = (state, { player, input }) => { state.picks[player] = (input as { n: number }).n.valueOf() }
  })
})

test('a move everyone may see is no leak', () => {
  const g = good()
  const { view } = g
  g.view = (s, v) => ({ ...view(s, v), picks: s.picks })
  expect(checkGame(g as Game, { games: 40 })?.check).toBe('secret-move')
  g.phases.pick.moves!.pick.seenBy = 'all'
  expect(checkGame(g as Game, { games: 40 })).toBeNull()
})

test('globals are back in place afterwards', () => {
  const before = [Math.random, Date, globalThis.fetch]
  checkGame(good() as Game, { games: 1 })
  expect([Math.random, Date, globalThis.fetch]).toEqual(before)
  expect(Date.now()).toBeGreaterThan(0)
})
