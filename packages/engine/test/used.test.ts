import { expect, test } from 'bun:test'
import { defineGame, refuse, z } from '@urcade/sdk'
import { Table } from './helpers.ts'

/** Shows one card after another, and marks each one. */
const cards = defineGame({
  id: 'cards',
  name: { en: 'Cards', bg: 'Карти' },
  players: [1, 4],
  setup: (ctx) => {
    ctx.use('c-1')
    return { before: [...ctx.used] as string[] }
  },
  start: 'show',
  phases: {
    show: {
      seconds: 10,
      moves: {
        take: {
          input: z.object({ id: z.string() }),
          change: true,
          run(state, { input }, ctx) {
            ctx.use(input.id)
            if (input.id === 'c-9') refuse('no')
            state.before = [...ctx.used]
          },
        },
      },
      done: () => false,
      end: (_state, ctx) => ctx.finish(),
    },
  },
  view: (state) => state,
  twin: null,
  guide: { play: '', moves: {} },
  bot: () => null,
})

const before = (t: Table) => (t.view('a').play!.view as { before: string[] }).before

test('a game knows what it has used on this server, and says what it uses now', () => {
  const t = new Table({ cards }).join('a')
  t.host({ do: 'choose', game: 'cards' })
  const started = t.send({ type: 'host', device: 'a', command: { do: 'start' }, used: ['c-3', 'c-2'] })
  expect(before(t)).toEqual(['c-3', 'c-2', 'c-1'])
  expect(started.used).toEqual({ game: 'cards', ids: ['c-1'] })

  const moved = t.move('a', 'take', { id: 'c-3' })
  expect(moved.used).toEqual({ game: 'cards', ids: ['c-3'] })
  // Used again: the newest now.
  expect(before(t)).toEqual(['c-2', 'c-1', 'c-3'])
  expect(t.send({ type: 'alarm' }).used).toBeUndefined()
})

test('a move that was turned down has used nothing', () => {
  const t = new Table({ cards }).join('a').start('cards')
  const r = t.move('a', 'take', { id: 'c-9' })
  expect(r.refused).toBe('no')
  expect(r.used).toBeUndefined()
  t.move('a', 'take', { id: 'c-4' })
  expect(before(t)).toEqual(['c-1', 'c-4'])
})

test('only ids, because this outlives the room: nothing a player wrote', () => {
  const t = new Table({ cards }).join('a').start('cards')
  const r = t.move('a', 'take', { id: 'Ivan was here' })
  expect(r.refused).toBe('game-error')
  expect(r.error?.message).toContain('ctx.use')
  expect(r.used).toBeUndefined()
})

test('a game saved before there was such a list goes on', () => {
  const t = new Table({ cards }).join('a').start('cards')
  delete t.room.running!.used
  t.move('a', 'take', { id: 'c-4' })
  expect(before(t)).toEqual(['c-4'])
})
