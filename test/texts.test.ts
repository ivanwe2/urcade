import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { phoneView } from '@urcade/engine'
import { createRandom, seedFrom, type Text } from '@urcade/sdk'
import { games } from '../games/index.ts'
import { screens } from '../games/screens.ts'
import { Table } from '../packages/engine/test/helpers.ts'

/** Plays with the game's own bots and collects every reason and award it gives. */
function given(id: string): { reasons: Set<string>; awards: Set<string> } {
  const [reasons, awards] = [new Set<string>(), new Set<string>()]
  const game = games[id]!
  for (let seed = 1; seed <= 12; seed++) {
    const random = createRandom(seedFrom(seed))
    const size = random.int(game.players[0], Math.min(game.players[1], game.players[0] + 5))
    const devices = Array.from({ length: size }, (_, i) => `d${i}`)
    const options = Object.fromEntries(Object.entries(game.options ?? {}).map(([k, o]) => [k, random.pick(Object.keys(o.values))]))
    const t = new Table({ [id]: game }, seed).join(...devices).start(id, options)
    for (let i = 0; i < 2000 && t.room.running; i++) {
      for (const device of devices) {
        const seat = phoneView(t.room, device, t.now, t.games)
        if (!seat.play?.may || seat.play.moved.includes(seat.you!) || random.next() < 0.1) continue
        const move = game.bot(seat.play.view, {
          players: seat.people.map(({ id, name }) => ({ id, name })), present: seat.people.map((p) => p.id), moved: seat.play.moved,
          phase: seat.play.phase, lang: seat.lang, options: seat.play.options, player: seat.you, random,
        })
        if (move) t.move(device, move.move, move.input)
      }
      for (const row of t.view(null).play?.board ?? []) for (const g of row.gained) reasons.add(g.reason)
      t.wait(5)
    }
    for (const a of t.view(null).results?.awards ?? []) awards.add(a.award)
  }
  return { reasons, awards }
}

for (const id of Object.keys(games)) {
  test(`${id} has every text it needs, in both languages`, () => {
    const { text } = screens[id]!
    const both = (t: Text | undefined, what: string) => {
      expect(t?.bg?.trim(), `${what} in bg, in games/${id}/text.ts`).toBeTruthy()
      expect(t?.en?.trim(), `${what} in en, in games/${id}/text.ts`).toBeTruthy()
    }
    both(text.name, 'name')
    both(text.about, 'about')
    expect(text.name).toEqual(games[id]!.name)
    expect(text.rules.bg.length).toBe(text.rules.en.length)
    expect(text.rules.en.length, 'three short lines at most').toBeLessThanOrEqual(3)
    const { reasons, awards } = given(id)
    for (const r of reasons) both(text.reasons[r], `reasons['${r}']`)
    for (const a of awards) both(text.awards[a], `awards['${a}']`)
    for (const [, code] of readFileSync(`games/${id}/game.ts`, 'utf8').matchAll(/refuse\('([^']+)'\)/g)) both(text.refused?.[code!], `refused['${code}']`)
  }, 60_000)
}
