import { describe, expect, test } from 'bun:test'
import highest from '../../../games/highest/game.ts'
import { clientMessage } from '../src/index.ts'
import { notes, Table } from './helpers.ts'

const table = () => new Table({ notes, highest })
const wishes = (t: Table) => Object.fromEntries(t.view('a').people.map((p) => [p.name, p.wish]))

describe('what people would like to play next', () => {
  test('everyone sees everyone\'s wish, and can change it or take it back', () => {
    const t = table().join('a', 'b')
    expect(wishes(t)).toEqual({ a: null, b: null })
    t.send({ type: 'wish', device: 'b', game: 'highest' })
    expect(wishes(t)).toEqual({ a: null, b: 'highest' })
    t.send({ type: 'wish', device: 'b', game: 'notes' })
    expect(wishes(t)).toEqual({ a: null, b: 'notes' })
    t.send({ type: 'wish', device: 'b', game: null })
    expect(wishes(t)).toEqual({ a: null, b: null })
  })

  test('a wish decides nothing', () => {
    const t = table().join('a', 'b')
    t.send({ type: 'wish', device: 'b', game: 'highest' })
    expect(t.view('a').chosen).toBeNull()
  })

  test('not during a game, and gone once one starts', () => {
    const t = table().join('a', 'b')
    t.send({ type: 'wish', device: 'b', game: 'notes' })
    t.start('highest')
    expect(wishes(t)).toEqual({ a: null, b: null })
    expect(t.send({ type: 'wish', device: 'b', game: 'notes' }).refused).toBe('not-now')
    t.host({ do: 'end' })
    expect(t.send({ type: 'wish', device: 'b', game: 'notes' }).refused).toBeUndefined()
  })

  test('a game that could not start leaves the wishes alone', () => {
    const t = table().join('a')
    t.send({ type: 'wish', device: 'a', game: 'highest' })
    t.host({ do: 'choose', game: 'highest' })
    expect(t.host({ do: 'start' }).refused).toBe('too-few')
    expect(wishes(t)).toEqual({ a: 'highest' })
  })

  test('only for people with a seat, and only for games there are', () => {
    const t = table().join('a')
    expect(t.send({ type: 'wish', device: 'stranger', game: 'highest' }).refused).toBe('no-seat')
    for (const game of ['nope', 'constructor', '__proto__']) expect(t.send({ type: 'wish', device: 'a', game }).refused).toBe('no-game')
    t.send({ type: 'invite', device: 'ai' })
    t.send({ type: 'join', device: 'ai', name: 'Claude', avatar: 'owl' })
    expect(t.send({ type: 'wish', device: 'ai', game: 'highest' }).refused).toBe('not-now')
  })

  test('a room saved before there were wishes', () => {
    const t = table().join('a', 'b')
    for (const s of t.room.seats) delete (s as { wish?: unknown }).wish
    expect(wishes(t)).toEqual({ a: null, b: null })
    t.send({ type: 'wish', device: 'a', game: 'highest' })
    expect(wishes(t)).toEqual({ a: 'highest', b: null })
  })

  test('the message', () => {
    expect(clientMessage.safeParse({ t: 'wish', game: 'highest' }).success).toBe(true)
    expect(clientMessage.safeParse({ t: 'wish', game: null }).success).toBe(true)
    expect(clientMessage.safeParse({ t: 'wish' }).success).toBe(false)
    expect(clientMessage.safeParse({ t: 'wish', game: 'x'.repeat(41) }).success).toBe(false)
  })
})
