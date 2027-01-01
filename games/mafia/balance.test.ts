import { expect, test } from 'bun:test'
import { createRandom, seedFrom, type Ctx, type PlayerId, type Random } from '@urcade/sdk'
import game, { NOBODY, targetsOf, type State } from './game.ts'

const GAMES = 3000

/** The range for this size and column, from RULES.md 'How many killers'. */
function rangeFor(size: number, better: boolean): [number, number] {
  if (size >= 19) return better ? [54, 58] : [27, 30]
  if (size >= 15) return better ? [58, 67] : [33, 39]
  if (size >= 10) return better ? [56, 71] : [39, 47]
  return better ? [57, 75] : [49, 57]
}

function makeCtx(players: readonly PlayerId[], random: Random, phase: string): Ctx {
  return {
    players: players.map((id) => ({ id, name: id })),
    present: players,
    moved: [],
    phase,
    lang: 'en',
    options: { reveal: 'end', talk: '4' },
    random,
    used: [],
    use: () => {},
    score: () => {},
    award: () => {},
    ask: () => {},
    say: () => {},
    elapsed: 0,
    memory: null,
    remember: () => {},
    finish: () => {},
  }
}

/** One game with the made-up players of RULES.md. True when the town wins. */
function playGame(size: number, better: boolean, random: Random): boolean {
  const ids: PlayerId[] = Array.from({ length: size }, (_, i) => `p${i + 1}`)
  const nightCtx = makeCtx(ids, random, 'night')
  const voteCtx = makeCtx(ids, random, 'vote')
  const state: State = game.setup(nightCtx)
  const checked = new Set<PlayerId>()
  let spoken = false

  for (let guard = 0; guard < 1000; guard++) {
    game.phases.night.start!(state, nightCtx)
    const detective = ids.find((id) => state.roles[id] === 'detective')
    for (const id of [...state.alive]) {
      const role = state.roles[id]
      if (role === 'killer') {
        const target = spoken && detective && state.alive.includes(detective) ? detective : random.pick(targetsOf(state, id))
        game.phases.night.moves!.choose.run(state, { player: id, input: { target } }, nightCtx)
      } else if (role === 'detective') {
        const fresh = targetsOf(state, id).filter((target) => !checked.has(target))
        const target = random.pick(fresh.length ? fresh : targetsOf(state, id))
        checked.add(target)
        game.phases.night.moves!.choose.run(state, { player: id, input: { target } }, nightCtx)
      } else if (role === 'doctor') {
        const targets = targetsOf(state, id)
        const target = spoken && detective && targets.includes(detective) ? detective : random.pick(targets)
        game.phases.night.moves!.choose.run(state, { player: id, input: { target } }, nightCtx)
      }
    }
    game.phases.night.end(state, nightCtx)
    if (state.won) return state.won === 'town'

    const known = detective && state.alive.includes(detective)
      ? [...checked].filter((id) => state.alive.includes(id) && state.roles[id] === 'killer')
      : []
    let target: PlayerId | typeof NOBODY
    if (known.length) {
      spoken = true
      target = random.pick(known)
    } else if (better && random.next() < 0.2) {
      target = random.pick(state.alive.filter((id) => state.roles[id] === 'killer'))
    } else {
      const pool = spoken
        ? state.alive.filter((id) => id !== detective && !(checked.has(id) && state.roles[id] !== 'killer'))
        : state.alive
      target = pool.length ? random.pick(pool) : NOBODY
    }
    game.phases.vote.start!(state, voteCtx)
    for (const id of [...state.alive]) {
      game.phases.vote.moves!.vote.run(state, { player: id, input: { target: target === id ? NOBODY : target } }, voteCtx)
    }
    game.phases.vote.end(state, voteCtx)
    if (state.won) return state.won === 'town'
  }
  throw new Error('game did not end')
}

for (let size = 6; size <= 20; size++) {
  for (const better of [false, true] as const) {
    test(`town win rate, ${size} players, ${better ? 'slightly better votes' : 'random votes'}`, () => {
      let wins = 0
      for (let i = 0; i < GAMES; i++) {
        const random = createRandom(seedFrom(7_000_000 + size * 10_000 + (better ? 5_000 : 0) + i))
        if (playGame(size, better, random)) wins++
      }
      const rate = (wins / GAMES) * 100
      const [low, high] = rangeFor(size, better)
      const label = `${size} players, ${better ? 'slightly better' : 'random'} votes: ${rate.toFixed(1)}%`
      expect(rate, `${label} should be at least ${low - 3}%`).toBeGreaterThanOrEqual(low - 3)
      expect(rate, `${label} should be at most ${high + 3}%`).toBeLessThanOrEqual(high + 3)
    }, 30_000)
  }
}
