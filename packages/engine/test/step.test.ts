import { describe, expect, test } from 'bun:test'
import { defineGame, seedFrom, z } from '@urcade/sdk'
import highest from '../../../games/highest/game.ts'
import { nextAlarm, step } from '../src/index.ts'
import { notes, Table } from './helpers.ts'

const table = () => new Table({ notes, highest })

describe('people', () => {
  test('a name pops up for everyone', () => {
    const t = table().join('ivan', 'mira')
    expect(t.view('mira').people.map((p) => p.name)).toEqual(['ivan', 'mira'])
    expect(t.view('mira').you).toBe('p2')
    expect(t.view(null).you).toBeNull()
  })

  test('no two names that look the same, in any alphabet', () => {
    const t = table().join('Ivan')
    const join = (name: string) => t.send({ type: 'join', device: `d-${name}`, name, avatar: 'fox' }).refused
    expect(join('ivan')).toBe('name-taken')
    expect(join(' IVAN ')).toBe('name-taken')
    expect(join('Ivаn')).toBe('name-taken') // Cyrillic а
    expect(join('Iv\u200ban')).toBe('name-taken')
    expect(join('')).toBe('bad-name')
    expect(join('...')).toBe('bad-name')
    expect(join('a'.repeat(15))).toBe('bad-name')
    expect(join('Иван')).toBeUndefined()
  })

  test('joining again from the same phone keeps the seat', () => {
    const t = table().join('ivan')
    t.send({ type: 'join', device: 'ivan', name: 'Vanko', avatar: 'owl' })
    expect(t.view('ivan').people).toEqual([{ id: 'p1', name: 'Vanko', avatar: 'owl', here: 'yes', watching: false, agent: false, wish: null }])
  })

  test('devices are never shown', () => {
    const t = table()
    t.send({ type: 'join', device: 'secret-key', name: 'ivan', avatar: 'fox' })
    expect(JSON.stringify([t.view('secret-key'), t.view(null)])).not.toContain('secret-key')
  })

  test('someone who comes during a game watches, then plays the next one', () => {
    const t = table().join('a', 'b').start('highest').join('late')
    expect(t.view('late').people[2]!.watching).toBe(true)
    expect(t.view('late').play!.playing).toBe(false)
    expect(t.move('late', 'pick', { n: 3 }).refused).toBe('watching')
    t.host({ do: 'end' })
    t.start('highest')
    expect(t.view('late').play!.playing).toBe(true)
  })

  test('removed means removed', () => {
    const t = table().join('a', 'b', 'c').start('highest')
    expect(t.host({ do: 'remove', seat: 'p2' }).bye).toEqual([{ device: 'b', why: 'removed' }])
    expect(t.send({ type: 'join', device: 'b', name: 'bb', avatar: 'fox' }).refused).toBe('removed')
    expect(t.send({ type: 'connect', device: 'b' }).refused).toBe('removed')
    expect(t.view('a').people.find((p) => p.id === 'p2')!.here).toBe('gone') // still on the board of this game
  })

  test('a locked room lets nobody new in, but everyone back', () => {
    const t = table().join('a', 'b')
    t.host({ do: 'lock', on: true })
    expect(t.view(null).locked).toBe(true)
    expect(t.send({ type: 'join', device: 'c', name: 'c', avatar: 'fox' }).refused).toBe('locked')
    t.send({ type: 'disconnect', device: 'b' })
    expect(t.send({ type: 'connect', device: 'b' }).refused).toBeUndefined()
    // A new phone for someone who's already in is fine.
    expect(t.send({ type: 'handover', seat: 'p2', device: 'b2' }).refused).toBeUndefined()
    t.host({ do: 'lock', on: false })
    expect(t.send({ type: 'join', device: 'c', name: 'c', avatar: 'fox' }).refused).toBeUndefined()
  })

  test('a seat moves to another phone, with everything in it', () => {
    const t = table().join('a', 'b').start('highest')
    t.move('b', 'pick', { n: 7 })
    expect(t.send({ type: 'handover', seat: 'p2', device: 'b2' }).bye).toEqual([{ device: 'b', why: 'moved' }])
    expect(t.view('b2').play!.view).toMatchObject({ mine: 7 })
    expect(t.view('b').you).toBeNull()
    expect(t.send({ type: 'handover', seat: 'p1', device: 'b2' }).refused).toBe('has-seat')
  })
})

describe('host', () => {
  test('whoever may host, even when they come later, and back when they return', () => {
    const t = table().join('friend')
    expect(t.room.host).toBe('p1')
    t.send({ type: 'join', device: 'ivan', name: 'ivan', avatar: 'fox', mayHost: true })
    expect(t.room.host).toBe('p2')
    t.send({ type: 'disconnect', device: 'ivan' })
    t.wait(59)
    expect(t.room.host).toBe('p2')
    t.wait(1)
    expect(t.room.host).toBe('p1')
    t.send({ type: 'connect', device: 'ivan' })
    expect(t.room.host).toBe('p2')
  })

  test('only the host commands', () => {
    const t = table().join('a', 'b')
    expect(t.host({ do: 'choose', game: 'highest' }, 'b').refused).toBe('not-host')
    expect(t.host({ do: 'choose', game: 'highest' }, 'stranger').refused).toBe('not-host')
    expect(t.host({ do: 'remove', seat: 'p1' }).refused).toBe('no-seat') // not yourself
  })

  test('too few, too many, no such game', () => {
    const t = table().join('a')
    expect(t.host({ do: 'start' }).refused).toBe('no-game')
    expect(t.host({ do: 'choose', game: 'toString' }).refused).toBe('no-game')
    t.host({ do: 'choose', game: 'notes' })
    expect(t.host({ do: 'start' }).refused).toBe('too-few')
    t.join('b', 'c', 'd', 'e')
    expect(t.host({ do: 'start' }).refused).toBe('too-many')
  })

  test('unknown options fall back to the default', () => {
    const t = table().join('a', 'b')
    t.host({ do: 'choose', game: 'notes', options: { length: 'huge', evil: 'x' } })
    expect(t.room.chosen!.options).toEqual({ length: 'short' })
    t.host({ do: 'choose', game: 'notes', options: { length: 'long' } })
    expect(t.room.chosen!.options).toEqual({ length: 'long' })
  })
})

describe('moves', () => {
  test('one each, and the phase ends when everyone has moved', () => {
    const t = table().join('a', 'b').start('highest')
    expect(t.move('a', 'pick', { n: 3 }).refused).toBeUndefined()
    expect(t.move('a', 'pick', { n: 4 }).refused).toBe('already')
    expect(t.phase).toBe('pick')
    t.move('b', 'pick', { n: 9 })
    expect(t.phase).toBe('reveal')
    expect(t.view('a').play!.board![0]).toEqual({ id: 'p2', points: 1, place: 1, gained: [{ points: 1, reason: 'highest' }], up: 0 })
  })

  test('sent twice counts once', () => {
    const t = table().join('a', 'b', 'c').start('highest')
    t.move('a', 'pick', { n: 3 }, { id: 'x' })
    const again = t.move('a', 'pick', { n: 3 }, { id: 'x' })
    expect(again.refused).toBeUndefined()
    expect(t.room.running!.moved).toEqual(['p1'])
  })

  test('a tap for a phase that is over is late, not a move in the next one', () => {
    const t = table().join('a', 'b').start('highest')
    const { phaseNo } = t.room.running!
    t.now += 30_001 // the alarm hasn't come yet
    expect(t.move('a', 'pick', { n: 3 }, { phaseNo }).refused).toBe('too-late')
    expect(t.phase).toBe('reveal')
  })

  test('bad input, unknown moves and refusals change nothing', () => {
    const t = table().join('a', 'b').start('notes')
    const before = JSON.stringify(t.room.running)
    expect(t.move('a', 'note', { text: 5 }).refused).toBe('bad-input')
    expect(t.move('a', 'nope', {}).refused).toBe('not-now')
    expect(t.move('a', 'constructor', {}).refused).toBe('not-now')
    expect(t.move('a', 'note', { text: 'rude' }).refused).toBe('rude')
    expect(JSON.stringify(t.room.running)).toBe(before)
  })

  test('a bug in a move is refused and reported, and the game goes on', () => {
    const t = table().join('a', 'b').start('notes')
    const r = t.move('a', 'note', { text: 'bug' })
    expect(r.refused).toBe('game-error')
    expect(r.error?.message).toBe('bug')
    expect(t.phase).toBe('write')
  })

  test('changing a move, when the game allows it', () => {
    const t = table().join('a', 'b').start('notes')
    t.move('a', 'draft', { text: 'one' })
    expect(t.move('a', 'draft', { text: 'two' }).refused).toBeUndefined()
    expect(t.view('a').play!.view).toMatchObject({ mine: 'two' })
  })
})

describe('time', () => {
  test('a phase ends by itself', () => {
    const t = table().join('a', 'b').start('highest').wait(29)
    expect(t.phase).toBe('pick')
    t.wait(1)
    expect(t.phase).toBe('reveal')
  })

  test('not before its shortest time, and then at once', () => {
    const t = table().join('a', 'b').start('notes')
    t.move('a', 'note', { text: 'x' })
    t.move('b', 'note', { text: 'yy' })
    t.wait(4)
    expect(t.phase).toBe('write')
    t.wait(1)
    expect(t.phase).toBe('read')
  })

  test('no alarm in the past once the shortest time is over', () => {
    const t = table().join('a', 'b').start('notes').wait(7)
    expect(nextAlarm(t.room, t.now)!).toBeGreaterThan(t.now)
  })

  test('a pause stops the clock', () => {
    const t = table().join('a', 'b').start('highest').wait(10)
    t.host({ do: 'pause' })
    t.wait(300)
    expect(t.view('a').play).toMatchObject({ left: 20_000, ticking: false })
    expect(t.move('a', 'pick', { n: 1 }).refused).toBe('paused')
    t.host({ do: 'resume' })
    t.wait(19)
    expect(t.phase).toBe('pick')
    t.wait(1)
    expect(t.phase).toBe('reveal')
  })

  test('nothing ends during a pause, whoever leaves', () => {
    const t = table().join('a', 'b', 'c').start('highest')
    t.move('a', 'pick', { n: 1 })
    t.move('b', 'pick', { n: 2 })
    t.host({ do: 'pause' })
    t.send({ type: 'disconnect', device: 'c' })
    t.wait(90)
    expect(t.view('a').people[2]!.here).toBe('gone')
    expect(t.phase).toBe('pick')
    t.host({ do: 'resume' })
    expect(t.phase).toBe('reveal')
  })

  test('after a crash everyone has the same time left', () => {
    const t = table().join('a', 'b').start('highest').wait(10)
    const aliveAt = t.now
    t.now += 45_000
    t.send({ type: 'restart', aliveAt })
    t.wait(5)
    expect(t.view('a').play).toMatchObject({ left: 20_000, ticking: false }) // nobody is back yet
    t.send({ type: 'connect', device: 'b' })
    t.wait(19)
    expect(t.phase).toBe('pick')
    t.wait(1)
    expect(t.phase).toBe('reveal')
  })

  test('time while the hub is down does not count as being away', () => {
    const t = table().join('a', 'b').start('highest').wait(10)
    // A tidy stop: everyone is disconnected first, then the hub is down for a while.
    t.send({ type: 'disconnect', device: 'a' })
    t.send({ type: 'disconnect', device: 'b' })
    const aliveAt = t.now
    t.now += 20 * 60_000
    t.send({ type: 'restart', aliveAt })
    expect(t.last.closed).toBeUndefined()
    expect(t.view(null).people.map((p) => p.here)).toEqual(['away', 'away'])
    t.send({ type: 'connect', device: 'a' })
    expect(t.view('a').play).toMatchObject({ phase: 'pick', left: 20_000 })
  })

  test('the round stops waiting for someone after a minute', () => {
    const t = table().join('a', 'b').start('notes')
    const { phaseNo } = t.room.running!
    t.host({ do: 'pause' })
    t.send({ type: 'disconnect', device: 'b' })
    t.wait(61)
    expect(t.view('a').people[1]!.here).toBe('gone')
    t.host({ do: 'resume' })
    t.wait(5)
    t.move('a', 'note', { text: 'x' })
    expect(t.room.running!.phaseNo).toBe(phaseNo + 1)
    t.send({ type: 'connect', device: 'b' })
    expect((t.room.running!.state as { left: string[] }).left).toEqual(['-p2', '+p2'])
  })

  test('an empty room closes after 15 minutes', () => {
    const t = table().join('a')
    t.send({ type: 'disconnect', device: 'a' })
    t.wait(14 * 60)
    expect(t.last.closed).toBeUndefined()
    t.now += 60_000
    expect(t.send({ type: 'alarm' }).closed).toBe(true)
  })
})

describe('the model', () => {
  const start = () => {
    const t = table().join('a', 'b')
    t.host({ do: 'choose', game: 'notes' })
    const { asks } = t.host({ do: 'start' })
    return { t, ask: asks[0]! }
  }
  const reply = (t: Table) => (t.view('a').play!.view as { reply: string }).reply

  test('a good reply is used', () => {
    const { t, ask } = start()
    expect(ask).toMatchObject({ system: 'Say a word', ms: 10_000 })
    expect(ask.schema).toMatchObject({ type: 'object', required: ['word'] })
    t.send({ type: 'reply', ask: ask.id, data: { word: 'hi' } })
    expect(reply(t)).toBe('hi')
  })

  test('a bad one is asked for once more, then the fallback', () => {
    for (const bad of [null, { nope: 1 }, { word: 'bad' }]) {
      const { t, ask } = start()
      expect(t.send({ type: 'reply', ask: ask.id, data: bad }).asks).toHaveLength(1)
      expect(reply(t)).toBeNull()
      expect(t.send({ type: 'reply', ask: ask.id, data: bad }).asks).toHaveLength(0)
      expect(reply(t)).toBe('spare (spare)')
    }
  })

  test('no reply in time means the fallback, and a late one is ignored', () => {
    const { t, ask } = start()
    t.wait(10)
    expect(reply(t)).toBe('spare (spare)')
    t.send({ type: 'reply', ask: ask.id, data: { word: 'late' } })
    expect(reply(t)).toBe('spare (spare)')
  })

  test('a reply for a game that was ended never reaches the next one', () => {
    const { t, ask } = start()
    t.host({ do: 'end' })
    const [next] = t.host({ do: 'start' }).asks
    expect(next!.id).not.toBe(ask.id)
    t.send({ type: 'reply', ask: ask.id, data: { word: 'old' } })
    expect(reply(t)).toBeNull()
  })

  test('after a restart open requests are asked again', () => {
    const { t, ask } = start()
    t.wait(4)
    expect(t.send({ type: 'restart', aliveAt: t.now }).asks).toEqual([{ ...ask, ms: 6000 }])
  })
})

describe('people who come late', () => {
  type Late = { round: number; joined: string[]; at: number[] }
  const rounds = defineGame({
    id: 'rounds', name: { en: 'Rounds', bg: 'Рундове' }, players: [2, 3],
    setup: (): Late => ({ round: 0, joined: [], at: [] }),
    start: 'play',
    phases: {
      play: {
        seconds: 20,
        letIn: true,
        cue: 'write',
        moves: { go: { input: z.object({}), run: (state, _m, ctx) => void state.at.push(ctx.elapsed) } },
        start: (state) => void state.round++,
        end: (_state, ctx) => { ctx.say(`Round over`); return 'rest' },
      },
      rest: { seconds: 5, end: (state, ctx) => { if (state.round === 3) return ctx.finish(); ctx.say(null); return 'play' } },
    },
    joined: (state, player) => void state.joined.push(player),
    view: (state) => state, twin: null, guide: { play: '', moves: {} }, bot: () => ({ move: 'go', input: {} }),
  })
  const late = () => new Table({ rounds }).join('a', 'b').start('rounds')

  test('get in when the next round starts, not before', () => {
    const t = late().join('c')
    expect(t.view('c').play).toMatchObject({ playing: false, soon: true, may: false })
    expect(t.move('c', 'go', {}).refused).toBe('watching')
    t.wait(20)
    expect(t.view('c').play!.playing).toBe(false)
    t.wait(5)
    expect(t.view('c').play).toMatchObject({ phase: 'play', playing: true, may: true, soon: false })
    expect((t.room.running!.state as Late).joined).toEqual(['p3'])
    expect(t.view('a').people[2]!.watching).toBe(false)
    expect(t.move('c', 'go', {}).refused).toBeUndefined()
  })

  test('not more than the game can take, and not someone who has left again', () => {
    const t = late().join('c', 'd', 'e')
    t.send({ type: 'disconnect', device: 'c' })
    t.host({ do: 'pause' })
    t.wait(61)
    t.host({ do: 'resume' })
    t.wait(25)
    expect(t.room.running!.players).toEqual(['p1', 'p2', 'p4'])
    expect(t.view('e').play).toMatchObject({ playing: false, soon: false })
  })

  test('the board has them, with nothing yet, and the evening too', () => {
    const t = late().join('c').wait(75)
    expect(t.view('c').results!.board.map((r) => [r.id, r.points])).toEqual([['p1', 0], ['p2', 0], ['p3', 0]])
    expect(t.view('c').evening).toHaveLength(3)
  })

  test('the host line, the cue and how fast somebody was', () => {
    const t = late()
    expect(t.view('a').play).toMatchObject({ say: null, cue: 'write' })
    t.now += 1500
    t.move('a', 'go', {})
    t.host({ do: 'pause' })
    t.wait(100)
    t.host({ do: 'resume' })
    t.now += 1000
    t.move('b', 'go', {})
    expect((t.room.running!.state as Late).at).toEqual([1500, 2500]) // a pause isn't slowness
    expect(t.view(null).play).toMatchObject({ phase: 'rest', say: 'Round over', cue: null })
    t.wait(5)
    expect(t.view(null).play!.say).toBeNull()
  })
})

describe('AI players', () => {
  const withAgent = () => {
    const t = table().join('a')
    t.send({ type: 'invite', device: 'bot' })
    t.send({ type: 'join', device: 'bot', name: 'Claude', avatar: 'owl', mayHost: true })
    return t
  }

  test('everyone can see what they are', () => {
    expect(withAgent().view('a').people.map((p) => p.agent)).toEqual([false, true])
  })

  test('one open invitation at a time, four agents at most, and a locked room is no problem', () => {
    const t = table().join('a')
    t.send({ type: 'invite', device: 'old' })
    t.host({ do: 'lock', on: true })
    for (let i = 1; i <= 4; i++) {
      expect(t.send({ type: 'invite', device: `ai${i}` }).refused).toBeUndefined()
      expect(t.send({ type: 'join', device: `ai${i}`, name: `AI ${i}`, avatar: 'owl' }).refused).toBeUndefined()
    }
    expect(t.room.agents).toEqual(['ai1', 'ai2', 'ai3', 'ai4'])
    expect(t.send({ type: 'invite', device: 'ai5' }).refused).toBe('too-many-agents')
    t.host({ do: 'remove', seat: 'p3' })
    expect(t.send({ type: 'invite', device: 'ai5' }).refused).toBeUndefined()
  })

  test('they never become the host, and never play on alone', () => {
    const t = withAgent().start('highest')
    expect(t.room.host).toBe('p1')
    t.send({ type: 'disconnect', device: 'a' })
    t.wait(300)
    expect(t.room.host).toBe('p1')
    expect(t.phase).toBe('pick')
    expect(t.view('bot').play).toMatchObject({ ticking: false })
  })
})

describe('the end', () => {
  test('results, points for the evening, and back to the lobby', () => {
    const t = table().join('a', 'b', 'c').start('highest')
    for (let round = 0; round < 3; round++) {
      t.move('a', 'pick', { n: 9 })
      t.move('b', 'pick', { n: round === 0 ? 10 : 5 })
      t.move('c', 'pick', { n: 1 })
      t.wait(8)
    }
    const { results, status, evening } = t.view('a')
    expect(status).toBe('results')
    expect(results!.board.map((r) => [r.id, r.points, r.place])).toEqual([['p1', 2, 1], ['p2', 1, 2], ['p3', 0, 3]])
    expect(evening).toEqual([{ id: 'p1', points: 5, place: 1 }, { id: 'p2', points: 3, place: 2 }, { id: 'p3', points: 2, place: 3 }])
    t.host({ do: 'lobby' })
    expect(t.view('a')).toMatchObject({ status: 'lobby', results: null })
    expect(t.view('a').evening).toHaveLength(3)
  })

  test('a game that breaks ends, and the room stays', () => {
    const broken = defineGame({
      id: 'broken', name: { en: 'Broken', bg: 'Счупена' }, players: [1, 9],
      setup: () => ({}), start: 'a',
      phases: { a: { seconds: 5, moves: { go: { input: z.object({}), run() {} } }, end: () => 'nowhere' } },
      view: () => ({}), twin: null, guide: { play: '', moves: {} }, bot: () => null,
    })
    const t = new Table({ broken }).join('a', 'b').start('broken')
    t.wait(5)
    expect(t.last.error?.message).toContain('nowhere')
    expect(t.view('b')).toMatchObject({ status: 'lobby', broke: 'broken', play: null })
    expect(t.view('b').people).toHaveLength(2)
  })

  test('a game can remember something until the room closes', () => {
    const counting = defineGame({
      id: 'counting', name: { en: 'Counting', bg: 'Броене' }, players: [1, 9],
      setup: (ctx): { times: number } => {
        const times = ((ctx.memory as number | null) ?? 0) + 1
        ctx.remember(times)
        return { times }
      },
      start: 'a', phases: { a: { seconds: 5, end: (_s, ctx) => ctx.finish() } },
      view: (s) => s, twin: null, guide: { play: '', moves: {} }, bot: () => null,
    })
    const t = new Table({ counting }).join('a').start('counting')
    expect(t.view('a').play!.view).toEqual({ times: 1 })
    t.wait(5)
    expect(t.start('counting').view('a').play!.view).toEqual({ times: 2 })
  })

  test('a late tap on skip does not skip the next phase', () => {
    const t = table().join('a', 'b').start('highest')
    const no = t.room.running!.phaseNo
    t.wait(30)
    expect(t.host({ do: 'skip', no }).refused).toBe('too-late')
    expect(t.phase).toBe('reveal')
    t.host({ do: 'skip', no: no + 1 })
    expect(t.phase).toBe('pick')
  })

  test('skip goes where the game says', () => {
    const t = table().join('a', 'b').start('notes').wait(30)
    expect(t.phase).toBe('read')
    t.host({ do: 'skip' })
    expect(t.phase).toBe('write')
  })
})

test('two names for one object come apart at once, not only after a restart', () => {
  const twice = defineGame({
    id: 'twice', name: { en: 'Twice', bg: 'Два пъти' }, players: [1, 9],
    setup: () => { const one = { n: 0 }; return { a: one, b: one } },
    start: 'x', phases: { x: { seconds: 5, end: (s) => { s.a.n++; return 'x' } } },
    view: (s) => ({ a: s.a.n, b: s.b.n }), twin: null, guide: { play: '', moves: {} }, bot: () => null,
  })
  const t = new Table({ twice }).join('a')
  t.host({ do: 'choose', game: 'twice' })
  // Without saving in between, the way the hub keeps a room in memory.
  const { room } = t.host({ do: 'start' })
  const next = step(room, { type: 'alarm' }, t.now + 5000, t.games).room
  expect(next.running!.state).toEqual({ a: { n: 1 }, b: { n: 0 } })
})

test('the same seed gives the same game', () => {
  const run = (seed: number) => {
    const t = new Table({ highest }, seed).join('a', 'b').start('highest')
    return t.room.running!.seed
  }
  expect(run(5)).toEqual(run(5))
  expect(run(5)).not.toEqual(run(6))
  expect(seedFrom(1)).not.toEqual(seedFrom(2))
})
