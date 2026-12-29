import { describe, expect, test } from 'bun:test'
import { checkGame, describeProblem } from '@urcade/engine/check'
import { Table } from '../../packages/engine/test/helpers.ts'
import game, { mostChosen, NOBODY, wolvesFor, type Role, type State } from './game.ts'

test('passes the checks every game passes', () => {
  const problem = checkGame(game, { games: Number(process.env.CHECK_GAMES ?? 60) })
  expect(problem && describeProblem('mafia', problem)).toBeNull()
}, 60_000)

test('wolves for every size', () => {
  const sizes = Array.from({ length: 15 }, (_, i) => wolvesFor(i + 6))
  expect(sizes).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5])
})

test('the most chosen, and what a tie means', () => {
  expect(mostChosen(['a', 'b', 'a'])).toBe('a')
  expect(mostChosen(['a', 'b'])).toBeNull()
  expect(mostChosen([])).toBeNull()
})

type View = ReturnType<typeof game.view>

/** p1 and p2 are wolves, p3 is the seer, p4 the doctor, the rest are villagers. */
class Village {
  t: Table
  constructor(players = 7, options: Record<string, string> = {}, seed = 1) {
    this.t = new Table({ mafia: game }, seed).join(...Array.from({ length: players }, (_, i) => `p${i + 1}`))
    this.t.start('mafia', options)
    const roles: Role[] = ['wolf', 'wolf', 'seer', 'doctor']
    this.state.roles = Object.fromEntries(this.all.map((id, i) => [id, roles[i] ?? 'villager']))
    this.t.wait(20)
  }
  get all() { return this.t.room.running!.players }
  get state() { return this.t.room.running!.state as State }
  get phase() { return this.t.phase }
  view(who: string | null) { return this.t.view(who).play!.view as View }
  choose(who: string, target: string) { return this.t.move(who, 'choose', { target }).refused }
  vote(who: string, target: string) { return this.t.move(who, 'vote', { target }).refused }

  /** One night, with everyone else choosing someone harmless. */
  night(picks: Record<string, string>) {
    expect(this.phase).toBe('night')
    for (const [who, target] of Object.entries(picks)) expect(this.choose(who, target)).toBeUndefined()
    this.t.wait(40)
    expect(this.phase).toBe('morning')
    return this
  }
  toVote() {
    this.t.wait(12)
    expect(this.phase).toBe('talk')
    this.t.wait(240)
    expect(this.phase).toBe('vote')
    return this
  }
  day(votes: Record<string, string>) {
    this.toVote()
    for (const [who, target] of Object.entries(votes)) expect(this.vote(who, target)).toBeUndefined()
    if (this.phase === 'vote') this.t.wait(30)
    expect(this.phase).toBe('verdict')
    return this
  }
  next() {
    this.t.wait(12)
    return this
  }
}

describe('night', () => {
  test('nobody dies on the first one, but the seer learns something', () => {
    const v = new Village().night({ p1: 'p5', p2: 'p5', p3: 'p1' })
    expect(v.state.alive).toHaveLength(7)
    expect(v.view('p3').checked).toEqual({ who: 'p1', wolf: true })
    expect(v.view('p5').news).toMatchObject({ kind: 'first', who: [] })
  })

  test("the wolves' choice dies, unless the doctor is there", () => {
    const v = new Village().night({}).day({}).next()
    v.night({ p1: 'p5', p2: 'p5', p4: 'p6' })
    expect(v.view('p7').news).toMatchObject({ kind: 'died', who: ['p5'] })
    expect(v.state.alive).not.toContain('p5')
    v.day({}).next()
    v.night({ p1: 'p7', p2: 'p7', p4: 'p7' })
    expect(v.view('p7').news).toMatchObject({ kind: 'saved', who: [] })
    expect(v.state.alive).toContain('p7')
  })

  test('the doctor can not protect the same person twice in a row, but can later', () => {
    const v = new Village().night({ p4: 'p4' }).day({}).next()
    v.night({ p4: 'p4' }).day({}).next() // the first night didn't count
    expect(v.choose('p4', 'p4')).toBe('not-that-one')
    v.night({ p4: 'p6' }).day({}).next()
    expect(v.choose('p4', 'p4')).toBeUndefined()
  })

  test('wolves see each other choose, can change their mind, and never eat each other', () => {
    const v = new Village()
    v.choose('p1', 'p5')
    expect(v.view('p2').packPicks).toEqual({ p1: 'p5' })
    expect(v.view('p2').pack).toEqual(['p1'])
    v.choose('p1', 'p6')
    expect(v.view('p2').packPicks).toEqual({ p1: 'p6' })
    expect(v.choose('p1', 'p2')).toBe('not-that-one')
    for (const other of ['p3', 'p5', null]) expect(v.view(other)).toMatchObject({ pack: [], packPicks: {} })
  })

  test('wolves who disagree: one of the two, not always the same', () => {
    const victims = new Set<string | null>()
    for (let seed = 1; seed <= 20; seed++) {
      const v = new Village(7, {}, seed).night({ p1: 'p5', p2: 'p6' })
      victims.add(v.state.nights[0]!.victim)
    }
    expect([...victims].sort()).toEqual(['p5', 'p6'])
  })

  test('no choice, no victim', () => {
    const v = new Village().night({}).day({}).next().night({})
    expect(v.view('p5').news).toMatchObject({ kind: 'quiet' })
  })

  test('it never ends before 20 seconds, even when everyone has chosen', () => {
    const v = new Village()
    for (const id of v.all) v.choose(id, id === 'p5' ? 'p6' : 'p5')
    v.t.wait(19)
    expect(v.phase).toBe('night')
    v.t.wait(1)
    expect(v.phase).toBe('morning')
  })

  test('every phone gets the same kind of screen', () => {
    const v = new Village()
    for (const id of v.all) {
      const play = v.t.view(id).play!
      expect(play.may).toBe(true)
      expect(v.view(id).targets.length).toBeGreaterThanOrEqual(5)
    }
  })
})

describe('day', () => {
  test('more than half ready ends the talking', () => {
    const v = new Village().night({}).next()
    for (const id of ['p1', 'p2', 'p3']) v.t.move(id, 'ready', {})
    expect(v.phase).toBe('talk')
    v.t.move('p4', 'ready', {})
    expect(v.phase).toBe('vote')
  })

  test('the most votes go out, a tie sends nobody, and so does "nobody"', () => {
    const v = new Village(8).night({}).day({ p1: 'p7', p2: 'p7', p3: 'p1' })
    expect(v.view(null).news).toMatchObject({ kind: 'out', who: ['p7'] })
    expect(v.view(null).votes).toEqual({ p1: 'p7', p2: 'p7', p3: 'p1' })
    v.next().night({}).day({ p1: 'p5', p5: 'p1' })
    expect(v.view(null).news).toMatchObject({ kind: 'tie' })
    v.next().night({}).day({ p1: NOBODY, p2: NOBODY, p5: 'p1' })
    expect(v.view(null).news).toMatchObject({ kind: 'spared' })
    expect(v.state.alive).toHaveLength(7)
  })

  test('nobody sees a vote before all are in', () => {
    const v = new Village().night({}).toVote()
    v.vote('p1', 'p5')
    expect(v.view('p1').vote).toBe('p5')
    expect(v.view('p2')).toMatchObject({ vote: null, votes: null })
  })

  test('not yourself, not the dead', () => {
    const v = new Village(8).night({}).day({ p1: 'p7', p2: 'p7' }).next().night({}).toVote()
    expect(v.vote('p1', 'p1')).toBe('not-that-one')
    expect(v.vote('p1', 'p7')).toBe('not-that-one')
    expect(v.vote('p1', 'p99')).toBe('not-that-one')
  })

  test('the dead have one last vote, and nobody waits for it', () => {
    const v = new Village(9).night({}).day({ p1: 'p7', p2: 'p7' }).next()
    expect(v.choose('p7', 'p1')).toBe('not-you')
    v.night({}).toVote()
    expect(v.view('p7')).toMatchObject({ living: false, mayVote: true, hasLastVote: true })
    expect(v.vote('p7', 'p8')).toBeUndefined()
    for (const id of v.state.alive) v.vote(id, NOBODY)
    expect(v.phase).toBe('verdict')
    v.next().night({}).toVote()
    expect(v.view('p7')).toMatchObject({ mayVote: false, hasLastVote: false })
    expect(v.vote('p7', 'p8')).toBe('not-you')
  })
})

describe('what the others learn', () => {
  test('the role of the dead at once, or only at the end', () => {
    for (const [reveal, roles] of [['now', { p7: 'villager' }], ['end', {}]] as const) {
      const v = new Village(8, { reveal }).night({}).day({ p1: 'p7', p2: 'p7' })
      for (const who of ['p1', 'p5', 'p7', null]) expect(v.view(who).roles).toEqual(roles)
    }
  })

  test('the dead do not learn who the living are', () => {
    const v = new Village(8).night({}).day({ p1: 'p7', p2: 'p7' })
    expect(JSON.stringify(v.view('p7'))).not.toContain('wolf"')
  })
})

describe('the end', () => {
  test('no wolves left: the village wins', () => {
    const v = new Village().night({ p3: 'p1' }).day({ p3: 'p1', p4: 'p1' }).next()
    v.night({ p2: 'p5', p3: 'p2' })
    v.day({ p3: 'p2', p4: 'p2' }).next()
    expect(v.phase).toBe('story')
    expect(v.view('p5')).toMatchObject({ won: 'village', roles: { p1: 'wolf', p2: 'wolf', p3: 'seer' } })
    const board = Object.fromEntries(v.t.view(null).play!.board!.map((r) => [r.id, r.points]))
    expect(board).toEqual({ p1: 0, p2: 0, p3: 3 + 1 + 2, p4: 4, p5: 3, p6: 4, p7: 4 })
    v.t.wait(40)
    expect(v.t.view('p1').results!.winners!.sort()).toEqual(['p3', 'p4', 'p5', 'p6', 'p7'])
    expect(v.t.view('p1').evening.find((e) => e.id === 'p3')!.points).toBe(3)
  })

  test('half of the living are wolves: the wolves win, by night too', () => {
    const v = new Village(6).night({}).day({ p1: 'p5', p2: 'p5' }).next()
    v.night({ p1: 'p6', p2: 'p6' })
    v.next()
    expect(v.phase).toBe('story')
    expect(v.view(null).won).toBe('wolves')
  })

  test('someone who is away for a whole night is out, and the game goes on', () => {
    const v = new Village(8)
    v.t.send({ type: 'disconnect', device: 'p1' })
    v.night({}).day({}).next()
    expect(v.state.away).toEqual(['p1'])
    v.night({ p2: 'p5' })
    expect(v.state.alive).not.toContain('p1')
    expect(v.view(null).news!.who).toEqual(['p5', 'p1'])
    expect(v.state.lastVote).toEqual(['p5'])
  })

  test('a phone that was locked during the talk is no reason to die', () => {
    const v = new Village(8).night({})
    v.next()
    v.t.send({ type: 'disconnect', device: 'p5' })
    v.t.wait(100)
    v.t.send({ type: 'connect', device: 'p5' })
    v.t.wait(140)
    expect(v.phase).toBe('vote')
    expect(v.vote('p5', 'p1')).toBeUndefined()
    expect(v.state.alive).toContain('p5')
  })
})

describe('the narrator', () => {
  type Ask = { id: number; system: string; input: Record<string, unknown> }

  /** Plays random games and collects everything the narrator hears before the end. */
  const heard = (reveal: string) => {
    const all: { ask: Ask; village: Village }[] = []
    for (let seed = 1; seed <= 12; seed++) {
      const v = new Village(8, { reveal, talk: '2' }, seed)
      const send = v.t.send.bind(v.t)
      v.t.send = (event) => {
        const r = send(event)
        for (const ask of r.asks) if (v.phase !== 'story') all.push({ ask: ask as Ask, village: { state: structuredClone(v.state), t: v.t } as Village })
        return r
      }
      for (let i = 0; i < 40 && v.t.room.running; i++) {
        if (v.phase === 'night') v.choose('p1', v.view('p1').targets[(seed + i) % v.view('p1').targets.length] ?? '')
        if (v.phase === 'vote') for (const id of v.state.alive) v.vote(id, v.state.alive[(seed * 3 + i) % v.state.alive.length]!)
        v.t.wait(20)
      }
    }
    return all
  }

  test('hears no name of anybody alive, and no role that is still a secret', () => {
    for (const reveal of ['now', 'end']) {
      const all = heard(reveal)
      expect(all.length).toBeGreaterThan(20)
      for (const { ask, village } of all) {
        const { who, before: _, event, ...rest } = ask.input as { who: { name: string; was?: Role }[]; before: string[]; event: string }
        for (const { name, was } of who) {
          expect(village.state.alive).not.toContain(name)
          expect(was).toBe(reveal === 'end' ? undefined : village.state.roles[name])
        }
        expect(Object.keys(rest).sort()).toEqual(['night', 'stillAlive'])
        expect(event).not.toMatch(/p\d/)
        expect(ask.system).not.toMatch(/\bp\d+\b/)
      }
    }
  })

  const lastAsk = (v: Village) => v.t.room.running!.asks.at(-1)!
  const story = 'The bakery opened late, and the bread had an opinion about it.'

  test('its story shows up during the morning or the talk, and is gone at the vote', () => {
    const v = new Village(8)
    v.night({ p1: 'p7' })
    v.t.wait(20) // a slow model: people are talking already
    expect(v.phase).toBe('talk')
    v.t.send({ type: 'reply', ask: lastAsk(v).id, data: { text: story } })
    expect(v.t.view('p5').play!.say).toBe(story)
    v.t.wait(240)
    expect(v.phase).toBe('vote')
    expect(v.t.view('p5').play!.say).toBeNull()
  })

  test('a story about yesterday is thrown away, and a silent model changes nothing', () => {
    const v = new Village(8)
    v.night({ p1: 'p7' }).day({})
    const verdict = lastAsk(v).id
    v.t.wait(12)
    expect(v.phase).toBe('night')
    v.t.send({ type: 'reply', ask: verdict, data: { text: story } })
    expect(v.t.view('p5').play!.say).toBeNull()
  })

  test('tells everything at the end, and a written line stands in for the model', () => {
    const v = new Village(6)
    v.night({}).day({ p3: 'p1', p4: 'p1', p5: 'p1' })
    v.t.wait(12)
    v.night({}).day({ p3: 'p2', p4: 'p2', p5: 'p2' })
    v.t.wait(12)
    expect(v.phase).toBe('story')
    expect(JSON.stringify(lastAsk(v).input)).toContain('"role":"seer"')
    v.t.wait(35)
    expect(v.t.view('p5').play!.say!.length).toBeGreaterThan(20)
    v.t.wait(10)
    expect(v.t.view('p5').results!.say!.length).toBeGreaterThan(20)
  })
})
