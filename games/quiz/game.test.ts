import { describe, expect, test } from 'bun:test'
import { checkGame, describeProblem } from '@urcade/engine/check'
import { Table } from '../../packages/engine/test/helpers.ts'
import type { Outcome } from './game.ts'
import game from './game.ts'

type State = {
  teams: Record<string, number>
  points: number[]
  stage: number
  no: number
  current: { topic: string | null; level: number | null; ask: string; right: number; photo?: { piece: string; whole: string } | null } | null
  outcome: Outcome[] | null
}

const people = ['ana', 'bob', 'cem', 'dia', 'eli', 'fil'] as const
const seat = (who: string) => `p${people.indexOf(who as (typeof people)[number]) + 1}`

/** ana, bob and cem against dia, eli and fil. */
function table(options: Record<string, string> = {}, seed = 1) {
  const t = new Table({ quiz: game }, seed).join(...people)
  t.room.lang = 'bg'
  t.start('quiz', { length: 'short', ...options })
  people.forEach((who, i) => t.move(who, 'join', { team: i < 3 ? 0 : 1 }))
  return t.wait(8)
}
const state = (t: Table) => t.room.running!.state as State
const until = (t: Table, phase: string, stage?: number) => {
  for (let i = 0; i < 1500 && !(t.phase === phase && (stage === undefined || state(t).stage === stage)); i++) t.wait(1)
  expect(t.phase).toBe(phase)
  return t
}
/** ana, bob, cem, dia, eli, fil: + right, - wrong, another wrong one is ~, and . is nothing. */
function answer(t: Table, how: string) {
  const { right } = state(t).current!
  ;[...how].forEach((c, i) => c !== '.' && t.move(people[i]!, 'answer', { n: (right + { '+': 0, '-': 1, '~': 2 }[c]!) % 4 }))
}
const view = (t: Table, who: string | null) => t.view(who).play!.view as ReturnType<typeof game.view>

test('passes the checks every game passes', () => {
  const problem = checkGame(game)
  expect(problem && describeProblem(game.id, problem)).toBeNull()
}, 120_000)

describe('teams', () => {
  test('a full one takes nobody else, and whoever picks nothing gets the free place', () => {
    const t = new Table({ quiz: game }).join(...people).start('quiz')
    for (const who of ['ana', 'bob', 'cem']) expect(t.move(who, 'join', { team: 0 }).refused).toBeUndefined()
    expect(t.move('dia', 'join', { team: 0 }).refused).toBe('team-full')
    expect(t.move('dia', 'join', { team: 3 }).refused).toBe('no-such-team')
    expect(view(t, 'dia').teams.map((x) => x.full)).toEqual([true, false])
    t.wait(30)
    expect(people.map((who) => state(t).teams[seat(who)])).toEqual([0, 0, 0, 1, 1, 1])
  })

  test('shuffled: equal teams, and nothing to pick', () => {
    const t = new Table({ quiz: game }).join(...people).start('quiz', { mix: 'shuffle', teams: '3' })
    expect(t.view('ana').play!.may).toBe(false)
    expect(view(t, 'ana').teams.some((x) => x.full)).toBe(false)
    expect(Object.values(state(t).teams).sort()).toEqual([0, 0, 1, 1, 2, 2])
    t.wait(9)
    expect(t.phase).toBe('teams')
    expect(t.wait(1).phase).toBe('stage')
  })

  test('whoever comes late joins the smaller one at the next stage', () => {
    const t = until(table(), 'ask')
    t.send({ type: 'disconnect', device: 'fil' })
    t.send({ type: 'join', device: 'gus', name: 'gus', avatar: 'fox' })
    expect(view(t, 'gus').mine).toBeNull()
    expect(view(t, 'gus').votes).toEqual({})
    until(t, 'stage', 2)
    expect(view(t, 'gus').mine).not.toBeNull()
  })

  test('somebody else is the captain in every stage, and never somebody who left', () => {
    const t = table()
    const captains: (string | null)[] = []
    for (let stage = 1; stage <= 3; stage++) captains.push(view(until(t, 'stage', stage), null).teams[0]!.captain)
    expect(new Set(captains)).toEqual(new Set(['p1', 'p2', 'p3']))
    const gone = people[Number(captains[2]![1]) - 1]!
    t.send({ type: 'disconnect', device: gone })
    t.wait(61)
    expect(view(t, null).teams[0]!.captain).not.toBe(captains[2]!)
    expect(view(t, null).teams[0]!.captain).not.toBeNull()
  })
})

describe('a question', () => {
  test('ends as soon as every team agrees, and not while somebody disagrees', () => {
    const t = until(table(), 'ask')
    answer(t, '++-~~~')
    t.wait(10)
    expect(t.phase).toBe('ask')
    answer(t, '..+...')
    expect(t.phase).toBe('reveal')
  })

  test('takes 5 seconds at least, so nobody gives the others no chance to read', () => {
    const t = until(table(), 'ask')
    answer(t, '++++++')
    expect(t.phase).toBe('ask')
    expect(t.wait(5).phase).toBe('reveal')
  })

  test('only your own team sees your vote, and what the team would say', () => {
    const t = until(table(), 'ask')
    answer(t, '++-.-.')
    const { right } = state(t).current!
    expect(Object.keys(view(t, 'cem').votes).sort()).toEqual(['p1', 'p2', 'p3'])
    expect(view(t, 'cem').leading).toBe(right)
    expect(Object.keys(view(t, 'fil').votes)).toEqual(['p5'])
    expect(view(t, null).votes).toEqual({})
    expect(view(t, 'cem')).not.toHaveProperty('right')
  })

  test('most votes count, points by how hard it is, and who knew better is on the screen', () => {
    const t = until(table(), 'ask')
    const level = state(t).current!.level!
    answer(t, '++--~~') // dia says what cem says, eli and fil something else
    const { right } = state(t).current!
    t.move('dia', 'answer', { n: right })
    until(t, 'reveal')
    expect(state(t).outcome).toEqual([{ said: right, right: true, gained: level }, { said: (right + 2) % 4, right: false, gained: 0 }])
    expect(state(t).points).toEqual([level, 0])
    expect(t.room.running!.scores).toMatchObject({ p1: 1, p2: 1, p3: 0, p4: 1, p5: 0 })
    expect(view(t, null).votes.p4).toBe(right)
  })

  test('nobody answers: nobody gets anything, and the quiz goes on by itself to the end', () => {
    const t = table()
    for (let i = 0; i < 60 && t.room.running; i++) t.wait(30)
    expect(t.room.status).toBe('results')
    expect(t.view(null).results!.winners).toHaveLength(6) // all equal, at zero
  })

  test('nobody waits for a team that has left', () => {
    const t = until(table(), 'ask')
    for (const who of ['dia', 'eli', 'fil']) t.send({ type: 'disconnect', device: who })
    t.wait(61)
    until(t, 'ask')
    t.wait(5)
    answer(t, '+++...')
    expect(t.phase).toBe('reveal')
  })

  test('during a pause the question stays and the clock stands still', () => {
    const t = until(table(), 'ask')
    const { left } = t.view('ana').play!
    t.host({ do: 'pause' })
    t.wait(600)
    expect(view(t, 'ana').question!.ask).toBe(state(t).current!.ask)
    t.host({ do: 'resume' })
    expect(t.view('ana').play!.left).toBe(left)
  })
})

describe('stages', () => {
  test('a warm-up, a topic, close-ups, numbers, and one last question', () => {
    for (const [length, counts] of [['short', [3, 3, 2, 2, 1]], ['normal', [5, 6, 3, 3, 1]]] as const) {
      const t = table({ length })
      const seen: string[][] = [[], [], [], [], []]
      for (let i = 0; i < 2000 && t.room.running; i++) {
        const { stage, current } = state(t)
        // Most close-ups ask the same: what is it?
        const which = current?.photo?.piece ?? current?.ask
        if ((t.phase === 'ask' || t.phase === 'guess') && !seen[stage - 1]!.includes(which!)) seen[stage - 1]!.push(which!)
        t.wait(1)
      }
      expect(seen.map((s) => s.length)).toEqual([...counts])
      expect(new Set(seen.flat()).size, 'no question twice').toBe(counts.reduce((a, b) => a + b, 0))
    }
  })

  test('the topic with the most votes, and all its questions are about it', () => {
    const t = until(table(), 'topic')
    const { offered } = view(t, 'ana')
    for (const [who, n] of [['ana', 2], ['bob', 2], ['cem', 0], ['dia', 1], ['eli', 1], ['fil', 2]] as const) t.move(who, 'topic', { n })
    for (let no = 1; no <= 3; no++) {
      until(t, 'ask')
      expect(state(t).current!.topic).toBe(offered[2]!)
      until(t, 'reveal')
    }
  })

  test('a close-up: first only the piece, and the whole photo with the answer', () => {
    const t = until(table(), 'ask', 3)
    const { photo, level } = state(t).current!
    expect(view(t, 'ana').photo).toEqual({ piece: photo!.piece })
    expect(JSON.stringify(view(t, 'ana'))).not.toContain(photo!.whole)
    answer(t, '+++~~~')
    t.wait(5)
    expect(t.phase).toBe('reveal')
    expect(view(t, 'ana').photo).toMatchObject({ piece: photo!.piece, whole: photo!.whole, at: { x: expect.any(Number) } })
    expect(state(t).outcome![0]).toMatchObject({ right: true, gained: level })
    until(t, 'guess')
    expect(view(t, 'ana').photo).toBeNull()
  })

  test('a number: the middle guess of each team, the closest team gets 3', () => {
    const t = until(table(), 'guess')
    const before = [...state(t).points]
    const { right } = state(t).current!
    ;[10, 20, 900_000, 50, 60, 70].forEach((off, i) => t.move(people[i]!, 'guess', { n: right + off }))
    expect(t.phase).toBe('reveal')
    expect(state(t).outcome).toEqual([{ said: right + 20, right: true, gained: 3 }, { said: right + 60, right: false, gained: 0 }])
    expect(state(t).points).toEqual([before[0]! + 3, before[1]!])
    expect(t.room.running!.scores.p1).toBe(1)
  })

  test('the bet: topic first, then the question, then the points', () => {
    const t = until(table(), 'bet')
    const s = t.room.running!.state as State
    s.points = [9, 5]
    expect(view(t, 'ana').question).toBeNull()
    expect(view(t, 'ana').topic).toBe(state(t).current!.topic as never)
    expect(view(t, 'ana').bets).toEqual([0, 5, 9])
    for (const who of ['ana', 'bob', 'cem']) t.move(who, 'bet', { n: 2 })
    expect(view(t, 'dia').votes).toEqual({})
    for (const who of ['dia', 'eli', 'fil']) t.move(who, 'bet', { n: 1 })
    expect(t.phase).toBe('ask')
    expect(view(t, null).teams.map((x) => x.stake)).toEqual([9, 3])
    answer(t, '---+++')
    t.wait(5)
    expect(state(t).points).toEqual([0, 8])
    t.wait(15)
    const { results } = t.view('dia')
    expect([...results!.winners!].sort()).toEqual(['p4', 'p5', 'p6'])
    expect(results!.evening).toMatchObject({ p1: 0, p4: 3 })
  })

  test('nobody can lose more than they have', () => {
    const t = until(table(), 'bet')
    ;(t.room.running!.state as State).points = [1, 0]
    for (const who of people) t.move(who, 'bet', { n: 2 })
    answer(t, '---+++')
    t.wait(5)
    expect(state(t).points).toEqual([0, 3])
  })
})

test('a question that has come up on this server comes back last', () => {
  const t = table()
  const asked: string[] = []
  for (let i = 0; i < 2000 && t.room.running; i++) {
    t.wait(1)
    asked.push(...(t.last.used?.ids ?? []))
  }
  const first = new Set(asked)
  expect(first.size).toBe(11)
  t.host({ do: 'choose', game: 'quiz', options: { length: 'short' } })
  const again: string[] = [...(t.send({ type: 'host', device: 'ana', command: { do: 'start' }, used: [...first] }).used?.ids ?? [])]
  for (let i = 0; i < 2000 && t.room.running; i++) {
    t.wait(1)
    again.push(...(t.last.used?.ids ?? []))
  }
  expect([...new Set(again)].filter((id) => first.has(id))).toEqual([])
})

test('a quiz saved before there were close-ups goes on to its end', () => {
  for (const phase of ['ask', 'guess', 'bet']) {
    const t = until(table(), phase)
    const s = t.room.running!.state as State
    // Numbers were the third stage and the bet the fourth.
    if (phase !== 'ask') s.stage--
    delete s.current!.photo
    for (let i = 0; i < 60 && t.room.running; i++) t.wait(30)
    expect(t.room.status, phase).toBe('results')
    expect(t.view(null).broke, phase).toBeFalsy()
  }
})
