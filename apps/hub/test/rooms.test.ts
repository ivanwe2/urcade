import { afterEach, describe, expect, test } from 'bun:test'
import { defineGame, z, type Game } from '@urcade/sdk'
import { games } from '../../../games/index.ts'
import { World } from './helpers.ts'

let w: World
afterEach(async () => {
  await w?.end()
})

describe('seats', () => {
  test('a reload brings you back to your seat', async () => {
    w = new World()
    const { code, people } = await w.party(2)
    const guest = people[1]!
    const you = guest.view!.you
    guest.ws!.close()
    await people[0]!.until((v) => v.people[1]!.here === 'away')
    guest.got.length = 0
    await guest.open()
    guest.send({ t: 'enter', room: code.toLowerCase() })
    expect((await guest.until(() => true)).you).toBe(you)
    await people[0]!.until((v) => v.people[1]!.here === 'yes')
  })

  test('a second tab takes over, and the first one is told', async () => {
    w = new World()
    const { code, people } = await w.party(2)
    const first = people[1]!
    const second = await w.phone('second tab')
    second.cookie = first.cookie
    await second.open()
    expect((await first.next('bye')).why).toBe('replaced')
    second.send({ t: 'enter', room: code })
    expect((await second.until(() => true)).you).toBe('p2')
    expect(second.view!.people).toHaveLength(2)
    await Bun.sleep(30)
    expect(people[0]!.view!.people[1]!.here).toBe('yes')
  })

  test('moving a seat to another phone, once', async () => {
    w = new World()
    const { code, people } = await w.party(2)
    const [host, old] = people as [(typeof people)[0], (typeof people)[0]]
    host!.send({ t: 'handover', seat: 'p2' })
    const { code: key, until } = await host!.next('handover')
    expect(key).toMatch(/^[A-Z]{8}$/)
    expect(until - Date.now()).toBeGreaterThan(290_000)
    const fresh = await (await w.phone('new phone')).open()
    fresh.send({ t: 'enter', room: code })
    fresh.send({ t: 'claim', code: 'AAAAAAAA' })
    expect((await fresh.next('no')).code).toBe('bad-code')
    fresh.send({ t: 'claim', code: key })
    expect((await fresh.until((v) => v.you !== null)).you).toBe('p2')
    expect((await old!.next('bye')).why).toBe('moved')
    const third = await (await w.phone('third')).open()
    third.send({ t: 'enter', room: code })
    third.send({ t: 'claim', code: key })
    expect((await third.next('no')).code).toBe('bad-code')
  })

  test('removed people stay out', async () => {
    w = new World()
    const { code, people } = await w.party(2)
    people[0]!.send({ t: 'host', command: { do: 'remove', seat: 'p2' } })
    expect((await people[1]!.next('bye')).why).toBe('removed')
    await people[1]!.gone()
    await people[1]!.open()
    people[1]!.send({ t: 'enter', room: code })
    expect((await people[1]!.next('bye')).why).toBe('removed')
  })
})

describe('games', () => {
  test('a whole game of Highest over real sockets', async () => {
    w = new World()
    const { people } = await w.party(3)
    people[0]!.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    people[0]!.send({ t: 'host', command: { do: 'start' } })
    for (let round = 0; round < 3; round++) {
      for (const [i, p] of people.entries()) {
        await p.until((v) => v.play?.phase === 'pick' && (v.play.view as { round: number }).round === round + 1)
        p.move('pick', { n: 10 - i })
        await p.next('ok')
      }
      await people[0]!.until((v) => v.play?.phase === 'reveal')
      people[0]!.send({ t: 'host', command: { do: 'skip' } })
    }
    const end = await people[2]!.until((v) => v.status === 'results')
    expect(end.results!.board[0]).toMatchObject({ id: 'p1', points: 3, place: 1 })
    expect(end.evening[0]).toMatchObject({ id: 'p1', points: 5 })
  })

  test('hidden games and games an admin turned off can not be chosen', async () => {
    w = new World({ hidden: ['highest'] })
    const { people } = await w.party(1)
    const [admin] = people
    const hello = (await (await admin!.hello()).json()) as { games: { id: string }[]; admin: boolean }
    expect(hello.games.map((g) => g.id)).toEqual(Object.keys(games).filter((id) => id !== 'highest'))
    expect(hello.admin).toBe(true)
    admin!.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    expect((await admin!.next('no')).code).toBe('no-game')
    await admin!.post('/api/admin', { do: 'game', game: 'mafia', on: false })
    admin!.send({ t: 'host', command: { do: 'choose', game: 'mafia' } })
    expect((await admin!.next('no')).code).toBe('no-game')
    for (const game of ['highest', 'mafia']) {
      admin!.send({ t: 'wish', game })
      expect((await admin!.next('no')).code).toBe('no-game')
    }
  })

  test('the host sees what somebody would like to play', async () => {
    w = new World()
    const { people } = await w.party(3)
    people[2]!.send({ t: 'wish', game: 'mafia' })
    const v = await people[0]!.until((x) => x.people.some((y) => y.wish !== null))
    expect(v.people.map((x) => x.wish)).toEqual([null, null, 'mafia'])
  })

  test('the hub stops mid-round and everyone goes on with the same time left', async () => {
    let now = 1_000_000_000_000
    w = new World({ now: () => now })
    const { code, people } = await w.party(3)
    people[0]!.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    people[0]!.send({ t: 'host', command: { do: 'start' } })
    await people[1]!.until((v) => v.play !== null)
    people[1]!.move('pick', { n: 7 })
    await people[1]!.next('ok')
    now += 10_000
    const port = Number(w.hub.url.port)
    await w.stop()
    // Nobody was told that it's over, so every phone keeps trying.
    for (const p of people) {
      await p.gone()
      expect(p.got.some((m) => m.t === 'bye')).toBe(false)
    }
    now += 60_000
    w.start(port)
    for (const p of people) {
      p.got.length = 0
      await p.open()
      p.send({ t: 'enter', room: code })
    }
    const back = await people[1]!.until((v) => v.play !== null && v.people.every((x) => x.here === 'yes'))
    expect(back.play).toMatchObject({ phase: 'pick', left: 20_000, ticking: true, view: { mine: 7 } })
  })

  test('the model is asked, and its answer reaches the game', async () => {
    const asked: string[] = []
    w = new World({
      model: {
        name: 'fake',
        ask: async ({ system }) => {
          asked.push(system)
          return { ok: true, ms: 5, data: { question: 'What is the worst thing you ever cooked?' } }
        },
      },
    })
    const { people } = await w.party(4)
    people[0]!.send({ t: 'host', command: { do: 'choose', game: 'whobot' } })
    people[0]!.send({ t: 'host', command: { do: 'start' } })
    for (const p of people) await p.until((v) => v.play !== null)
    for (const p of people) p.move('question', { question: '', topic: '' })
    const v = await people[0]!.until((x) => x.play?.phase === 'write' || (x.play?.phase === 'mix' && asked.length > 0))
    expect(v.play!.game).toBe('whobot')
    expect(asked[0]).toContain('host a party game')
    const admin = (await (await people[0]!.post('/api/admin', { do: 'look' })).json()) as { model: unknown }
    expect(admin.model).toMatchObject({ name: 'fake', on: true, last: { ok: true } })
  })

  test('a model that breaks does not break the hub', async () => {
    w = new World({ model: { name: 'fake', ask: async () => { throw new Error('secret prompt') } } })
    const admin = await w.admin()
    const res = (await (await admin.post('/api/admin', { do: 'test-model' })).json()) as { sample: unknown; model: { last: unknown } }
    expect(res.sample).toBeNull()
    expect(res.model.last).toMatchObject({ ok: false, why: 'unreachable' })
    expect(w.log.join()).not.toContain('secret prompt')
  })

  test('a game that can not be shown ends, and the room goes on', async () => {
    const blind = defineGame({
      id: 'blind', name: { en: 'Blind', bg: 'Сляпа' }, players: [1, 9],
      setup: () => ({ n: 0 }), start: 'a',
      phases: { a: { seconds: 60, moves: { go: { input: z.object({}), run: (s) => void s.n++, change: true } }, done: () => false, end: (_s, ctx) => ctx.finish() } },
      view: (s) => { if (s.n > 0) throw new Error('secret answer'); return {} },
      twin: null, guide: { play: '', moves: {} }, bot: () => null,
    }) as Game
    w = new World({ games: { ...games, blind } })
    const { people } = await w.party(2)
    people[0]!.send({ t: 'host', command: { do: 'choose', game: 'blind' } })
    people[0]!.send({ t: 'host', command: { do: 'start' } })
    await people[1]!.until((v) => v.play !== null)
    people[1]!.move('go', {})
    const after = await people[1]!.until((v) => v.broke === 'blind')
    expect(after).toMatchObject({ status: 'lobby', play: null })
    expect(w.log.join()).toContain('could not be shown')
    expect(w.log.join()).not.toContain('secret answer')
    people[0]!.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    people[0]!.send({ t: 'host', command: { do: 'start' } })
    await people[1]!.until((v) => v.play?.game === 'highest')
  })

  test('a full disk does not stop the game', async () => {
    w = new World()
    const { people } = await w.party(2)
    w.store.saveRoom = () => { throw new Error('disk full') }
    people[0]!.send({ t: 'host', command: { do: 'choose', game: 'highest' } })
    people[0]!.send({ t: 'host', command: { do: 'start' } })
    await people[1]!.until((v) => v.play !== null)
    expect(w.log.join()).toContain('could not be saved')
  })

  test('a closed room is gone for everyone', async () => {
    w = new World()
    const { code, people } = await w.party(2)
    await people[0]!.post('/api/admin', { do: 'close', room: code })
    expect((await people[1]!.next('bye')).why).toBe('closed')
    expect(w.store.rooms()).toEqual([])
    const p = await (await w.phone()).open()
    p.send({ t: 'enter', room: code })
    expect((await p.next('no')).code).toBe('no-room')
  })
})

test('a phone hears only about what changed for it, and moves can be as big as a drawing', async () => {
  const sketch = defineGame({
    id: 'sketch', name: { en: 'Sketch', bg: 'Скица' }, players: [1, 9],
    setup: (): Record<string, number> => ({}), start: 'a',
    phases: { a: { seconds: 60, moves: { draw: { input: z.object({ dots: z.array(z.int()) }), change: true, run: (s, m) => void (s[m.player] = m.input.dots.length) } }, done: () => false, end: (_s, ctx) => ctx.finish() } },
    view: (s, { player }) => ({ mine: player ? (s[player] ?? 0) : 0 }), twin: null, guide: { play: 'Draw.', moves: { draw: 'dots' } }, bot: () => null,
  }) as Game
  w = new World({ games: { sketch } })
  const { people } = await w.party(3)
  const [host, a, b] = people as [(typeof people)[0], (typeof people)[0], (typeof people)[0]]
  host!.send({ t: 'host', command: { do: 'choose', game: 'sketch' } })
  host!.send({ t: 'host', command: { do: 'start' } })
  for (const p of people) await p.until((v) => v.play !== null)
  a!.move('draw', { dots: Array.from({ length: 6000 }, () => 123) })
  await b!.until((v) => v.play!.moved.length === 1)
  expect((await a!.until((v) => (v.play!.view as { mine: number }).mine > 0)).play!.view).toEqual({ mine: 6000 })
  b!.got.length = 0
  a!.move('draw', { dots: [1] }) // changes only what a sees
  await a!.until((v) => (v.play!.view as { mine: number }).mine === 1)
  await Bun.sleep(20)
  expect(b!.got).toEqual([])
  a!.send({ t: 'join', name: 'x'.repeat(5000), avatar: 'fox' })
  expect(await a!.gone()).toEqual({ code: 4009, reason: 'too-big' })
})

test('what a game has used is known in the next room, after the first one is gone', async () => {
  const cards = defineGame({
    id: 'cards', name: { en: 'Cards', bg: 'Карти' }, players: [1, 9],
    setup: (ctx) => {
      const before = [...ctx.used]
      ctx.use(`c-${before.length}`)
      return { before }
    },
    start: 'a',
    phases: { a: { seconds: 60, end: (_s, ctx) => ctx.finish() } },
    view: (s) => s, twin: null, guide: { play: 'Look.', moves: {} }, bot: () => null,
  }) as Game
  w = new World({ games: { cards } })
  const play = async () => {
    const { code, people } = await w.party(1)
    const host = people[0]!
    host.send({ t: 'host', command: { do: 'choose', game: 'cards' } })
    host.send({ t: 'host', command: { do: 'start' } })
    const { before } = (await host.until((v) => v.play !== null)).play!.view as { before: string[] }
    await host.post('/api/admin', { do: 'close', room: code })
    return before
  }
  expect(await play()).toEqual([])
  expect(await play()).toEqual(['c-0'])
  expect(w.store.rooms()).toEqual([])
  expect(await play()).toEqual(['c-0', 'c-1'])
})
