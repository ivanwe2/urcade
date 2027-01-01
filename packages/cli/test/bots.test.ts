import { afterEach, expect, test } from 'bun:test'
import { World } from '../../../apps/hub/test/helpers.ts'
import { games } from '../../../games/index.ts'
import { parseBots, startBots, type Bot } from '../src/bots.ts'

let w: World
let bots: Bot[] = []
afterEach(async () => {
  for (const b of bots) b.stop()
  await w?.end()
})

/** A room with an admin who doesn't play well, and bots who do. */
async function room(count: number, drop = 0) {
  w = new World()
  const { code, people } = await w.party(1)
  const admin = people[0]!
  bots = await startBots({ url: w.hub.url.origin, room: code, count, drop, seed: 7 }, games, [0, 20])
  await admin.until((v) => v.people.length === count + 1)
  const play = async (game: string, options = {}) => {
    admin.send({ t: 'host', command: { do: 'choose', game, options } })
    admin.send({ t: 'host', command: { do: 'start' } })
    await admin.until((v) => v.play !== null)
    // Nobody waits for the clock: once all the bots have moved, the host goes on.
    let skipped = 0
    for (;;) {
      const v = admin.view!
      if (v.status === 'results') return v
      const p = v.play
      const waiting = p && p.moved.length < count && ['pick', 'question'].some((m) => m === p.phase)
      if (p && !waiting && p.phaseNo !== skipped) {
        skipped = p.phaseNo
        admin.send({ t: 'host', command: { do: 'skip' } })
      }
      await Bun.sleep(5)
    }
  }
  return { admin, code, play }
}

for (const drop of [0, 0.1]) {
  test(`19 bots finish a game${drop ? ', though they keep losing their connection' : ''}`, async () => {
    const { play } = await room(19, drop)
    const end = await play('highest')
    expect(end.results!.board).toHaveLength(20)
    expect(end.people.filter((p) => p.name.startsWith('Bot'))).toHaveLength(19) // nobody has two seats
    for (const b of bots) expect(b.refused['bad-input'] ?? 0).toBe(0)
  }, 30_000)
}

test('they leave when told to, and when the room closes', async () => {
  const { admin, code } = await room(3)
  bots[0]!.stop()
  expect(await bots[0]!.done).toBe('stopped')
  await admin.until((v) => v.people.some((p) => p.here === 'away'))
  await admin.post('/api/admin', { do: 'close', room: code })
  expect(await bots[1]!.done).toBe('closed')
})

test('bots who were there before keep their names, and new ones take others', async () => {
  const { admin, code } = await room(3)
  const before = bots
  for (const b of before) b.stop()
  await admin.until((v) => v.people.filter((p) => p.here === 'away').length === 3)
  bots = await startBots({ url: w.hub.url.origin, room: code, count: 3, drop: 0, seed: 7 }, games, [0, 20])
  const { people } = await admin.until((v) => v.people.length === 7)
  expect(people.slice(1).map((p) => p.name).sort()).toEqual(['Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6'])
})

test('no such room', async () => {
  w = new World()
  bots = await startBots({ url: w.hub.url.origin, room: 'QQQQQ', count: 1, drop: 0, seed: 1 }, games)
  expect(await bots[0]!.done).toBe('no-room')
})

test('arguments', () => {
  expect(parseBots(['--room', 'abcde', '-n', '12', '--drop', '0.1', '--url', 'https://x.example/path'])).toEqual({ url: 'https://x.example', room: 'ABCDE', count: 12, drop: 0.1, seed: 1 })
  expect(parseBots([])).toContain('--room')
  expect(parseBots(['-n', '99', '--room', 'A'])).toContain('-n')
  expect(parseBots(['--drop', '2', '--room', 'A'])).toContain('--drop')
  expect(parseBots(['--url', 'nope', '--room', 'A'])).toContain('nope')
  expect(parseBots(['--what', 'x'])).toContain('--what')
})
