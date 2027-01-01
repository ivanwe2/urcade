import { describe, expect, test } from 'bun:test'
import { bank, numbers } from './questions/index.ts'
import { topics, type Level } from './questions/types.ts'

const all = topics.flatMap((topic) => bank[topic].map((q) => ({ topic, ...q })))
const length = (text: string) => [...text].length

test('no id and no question twice', () => {
  const ids = [...all, ...numbers].map((q) => q.id)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  const asks = [...all, ...numbers].map((q) => q.ask.toLowerCase())
  expect(asks.filter((a, i) => asks.indexOf(a) !== i)).toEqual([])
})

test.each([...topics])('%s has enough of every level for several evenings', (topic) => {
  for (const level of [1, 2, 3] as Level[]) expect(bank[topic].filter((q) => q.level === level).length, `level ${level}`).toBeGreaterThanOrEqual(8)
})

describe('every question', () => {
  test('has an id the server can keep, and a source', () => {
    for (const q of [...all, ...numbers]) {
      expect(q.id).toMatch(/^[a-z0-9-]{1,40}$/)
      expect(q.wiki, q.id).toMatch(/^(en|bg):\S/)
    }
    for (const q of all) expect(q.id.startsWith(`${q.topic}-`), q.id).toBe(true)
  })

  test('fits on a small phone', () => {
    for (const q of all) {
      expect(length(q.ask), q.id).toBeLessThanOrEqual(120)
      for (const o of [q.right, ...q.wrong]) expect(length(o), `${q.id}: ${o}`).toBeLessThanOrEqual(40)
    }
    for (const q of numbers) expect(length(q.ask), q.id).toBeLessThanOrEqual(120)
    for (const q of [...all, ...numbers]) expect(length(q.note ?? ''), q.id).toBeLessThanOrEqual(140)
  })

  test('has four different answers, and the question doesn’t hold the right one', () => {
    for (const q of all) {
      expect(new Set([q.right, ...q.wrong].map((o) => o.toLowerCase())).size, q.id).toBe(4)
      // Two letters are in many a word. That's no help.
      if (length(q.right) > 3) expect(q.ask.toLowerCase().includes(q.right.toLowerCase()), q.id).toBe(false)
    }
  })

  test('is written in Bulgarian, with Bulgarian quotation marks', () => {
    for (const q of [...all, ...numbers]) {
      expect(q.ask, q.id).toMatch(/\p{Script=Cyrillic}{3}/u)
      expect([q.ask, q.note ?? ''].join(' '), q.id).not.toMatch(/"|“[^“„]*“|[ыэё]/)
      expect(q.ask, q.id).toMatch(/[?….]$/)
    }
  })
})

test('the right answer isn’t usually the longest, or the quiz could be won by looking', () => {
  const longest = all.filter((q) => q.wrong.every((w) => length(w) < length(q.right)))
  expect(longest.length / all.length).toBeLessThan(0.34)
})

test('numbers are whole and can be typed', () => {
  for (const q of numbers) {
    expect(Number.isInteger(q.answer), q.id).toBe(true)
    expect(q.answer).toBeGreaterThanOrEqual(0)
    expect(q.answer).toBeLessThan(1_000_000)
  }
  expect(numbers.length).toBeGreaterThanOrEqual(40)
})
