import { expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pictures } from './questions/pictures.ts'

const folder = join(import.meta.dir, 'pictures')
const names = pictures.flatMap((q) => [q.photo.piece, q.photo.whole])
const length = (text: string) => [...text].length

test('enough of every level for several evenings', () => {
  for (const level of [1, 2, 3]) expect(pictures.filter((q) => q.level === level).length, `level ${level}`).toBeGreaterThanOrEqual(10)
})

test('every photo is there once, small enough for mobile data, and none is left over', () => {
  expect(new Set(names).size).toBe(names.length)
  expect(readdirSync(folder).filter((f) => f.endsWith('.webp')).sort()).toEqual(names.map((n) => `${n}.webp`).sort())
  for (const name of names) expect(statSync(join(folder, `${name}.webp`)).size, name).toBeLessThan(110_000)
})

test('the name of a file gives nothing away', () => {
  for (const name of names) expect(name).toMatch(/^[0-9a-f]{8}$/)
})

test('everybody can look up where a photo is from, and that anyone may use it', () => {
  const sources = readFileSync(join(folder, 'SOURCES.md'), 'utf8').split('\n')
  for (const { id, photo } of pictures) {
    const line = sources.find((l) => l.includes(`| ${id} |`))
    expect(line, id).toContain(`${photo.piece}`)
    expect(line, id).toContain(`${photo.whole}`)
    expect(line, id).toMatch(/https:\/\/commons\.wikimedia\.org\/wiki\/File:\S+.*\| (CC0|Public domain) \|/)
  }
  expect(existsSync(folder)).toBe(true)
})

test('the piece lies inside the whole photo', () => {
  for (const { id, photo: { at } } of pictures) {
    expect(at.size, id).toBeGreaterThan(0.05)
    expect(at.size, id).toBeLessThan(0.7)
    for (const from of [at.x, at.y]) {
      expect(from, id).toBeGreaterThanOrEqual(0)
      expect(from + at.size, id).toBeLessThanOrEqual(1.0001)
    }
  }
})

test('four short answers, in Bulgarian, and the right one isn’t usually the longest', () => {
  for (const q of pictures) {
    expect(q.id).toMatch(/^close-[0-9]{2}$/)
    const answers = [q.right, ...q.wrong]
    expect(new Set(answers.map((a) => a.toLowerCase())).size, q.id).toBe(4)
    // Two in a row next to each other, on a small phone.
    for (const a of answers) expect(length(a), `${q.id}: ${a}`).toBeLessThanOrEqual(24)
    expect(q.ask, q.id).toMatch(/\p{Script=Cyrillic}.*\?$/u)
    expect(length(q.note ?? ''), q.id).toBeLessThanOrEqual(140)
    expect(q.note ?? '', q.id).not.toMatch(/"|[ыэё]/)
  }
  expect(new Set(pictures.map((q) => q.id)).size).toBe(pictures.length)
  expect(pictures.filter((q) => q.wrong.every((w) => length(w) < length(q.right))).length / pictures.length).toBeLessThan(0.34)
})
