import { beforeEach, describe, expect, test } from 'bun:test'
import type { PhoneView, ServerMessage } from '@urcade/engine'
import { Connection, type SocketLike } from '../src/net/connection.ts'

class FakeSocket implements SocketLike {
  readyState = 0
  sent: { t: string; [k: string]: unknown }[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((e: { data: unknown }) => void) | null = null
  closed = false
  send(data: string) { this.sent.push(JSON.parse(data)) }
  close() { this.closed = true; this.readyState = 3 }
  up() { this.readyState = 1; this.onopen?.() }
  down() { this.readyState = 3; this.onclose?.() }
  get(m: ServerMessage) { this.onmessage?.({ data: JSON.stringify(m) }) }
}

/** A browser whose clock only moves by hand. */
class Browser {
  time = 0
  sockets: FakeSocket[] = []
  build = 'one'
  offline = false
  reloads = 0
  private ids = 0
  private timers = new Map<number, { at: number; f: () => void }>()
  c = new Connection('ABCDE', {
    hello: async () => { if (this.offline) throw new Error('offline'); return { build: this.build } },
    open: () => { const s = new FakeSocket(); this.sockets.push(s); return s },
    now: () => this.time,
    setTimeout: (f, ms) => { this.timers.set(++this.ids, { at: this.time + ms, f }); return this.ids },
    clearTimeout: (id) => void this.timers.delete(id as number),
    reload: () => void this.reloads++,
    newId: () => `m${++this.ids}`,
  })
  get last() { return this.sockets.at(-1)! }
  async wait(ms: number) {
    const until = this.time + ms
    for (;;) {
      await Bun.sleep(0)
      const next = [...this.timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0]
      if (!next) break
      this.timers.delete(next[0])
      this.time = next[1].at
      next[1].f()
    }
    this.time = until
    await Bun.sleep(0)
  }
}

const view = (phaseNo = 1) => ({ status: 'playing', you: 'p1', play: { phaseNo } }) as unknown as PhoneView
const room = (phaseNo?: number): ServerMessage => ({ t: 'room', view: view(phaseNo), address: null, waiting: false })

let b: Browser
beforeEach(async () => {
  b = new Browser()
  b.c.start()
  await b.wait(0)
  b.last.up()
  b.last.get(room())
})

test('enters the room and shows it', () => {
  expect(b.last.sent[0]).toEqual({ t: 'enter', room: 'ABCDE' })
  expect(b.c.state.link).toBe('open')
})

describe('getting back in', () => {
  test('after the connection drops, with growing pauses', async () => {
    b.last.down()
    expect(b.c.state.link).toBe('connecting')
    expect(b.c.state.view).not.toBeNull() // the screen stays as it was
    await b.wait(300)
    expect(b.sockets).toHaveLength(2)
    b.last.down()
    await b.wait(500)
    expect(b.sockets).toHaveLength(2)
    await b.wait(100)
    expect(b.sockets).toHaveLength(3)
  })

  test('when a new socket hangs without a word, like on an iPhone that just woke up', async () => {
    b.c.wake()
    await b.wait(0)
    expect(b.sockets).toHaveLength(2)
    await b.wait(4300)
    expect(b.sockets).toHaveLength(3)
    expect(b.sockets[1]!.closed).toBe(true)
    b.last.up()
    b.last.get(room())
    expect(b.c.state.link).toBe('open')
  })

  test('when the old socket pretends to be fine', async () => {
    await b.wait(16_000) // pings go out, nothing comes back
    expect(b.sockets.length).toBeGreaterThan(1)
  })

  test('a connection that answers stays', async () => {
    for (let i = 0; i < 20; i++) {
      await b.wait(5000)
      b.last.get({ t: 'pong' })
    }
    expect(b.sockets).toHaveLength(1)
  })

  test('when the network is away for a while', async () => {
    b.offline = true
    b.last.down()
    await b.wait(60_000)
    b.offline = false
    await b.wait(5000)
    b.last.up()
    b.last.get(room())
    expect(b.c.state.link).toBe('open')
  })

  test('an old socket that speaks up late is ignored', async () => {
    const old = b.last
    const { onmessage } = old
    b.c.wake()
    await b.wait(0)
    onmessage?.({ data: JSON.stringify({ t: 'bye', why: 'closed' }) })
    expect(b.c.state.link).toBe('connecting')
  })

  test('a new version of the page is loaded', async () => {
    b.build = 'two'
    b.last.down()
    await b.wait(300)
    expect(b.reloads).toBe(1)
  })
})

describe('moves', () => {
  const moves = (s: FakeSocket) => s.sent.filter((m) => m.t === 'move')

  test('one that got no answer is sent again, with the same id', async () => {
    b.c.move('pick', { n: 3 })
    const [first] = moves(b.last)
    expect(first).toMatchObject({ no: 1, move: 'pick', input: { n: 3 } })
    b.last.down()
    await b.wait(300)
    b.last.up()
    expect(moves(b.last)).toHaveLength(0) // not before the hub knows who this is
    b.last.get(room())
    expect(moves(b.last)).toEqual([first!])
    b.last.get({ t: 'ok', id: first!.id as string })
    b.last.down()
    await b.wait(300)
    b.last.up()
    b.last.get(room())
    expect(moves(b.last)).toHaveLength(0)
  })

  test('one made while offline keeps the phase it was made for', async () => {
    b.last.down()
    b.c.move('pick', { n: 3 })
    await b.wait(300)
    b.last.up()
    b.last.get(room(2))
    expect(moves(b.last)[0]).toMatchObject({ no: 1 }) // the hub will say it's too late
  })

  test('a refusal is shown, twice when it comes twice', () => {
    b.last.get({ t: 'no', code: 'already', id: 'x' })
    b.last.get({ t: 'no', code: 'already', id: 'y' })
    expect(b.c.state.refused).toEqual({ code: 'already', n: 2 })
  })
})

describe('goodbyes', () => {
  test('another tab took over: no fight, until the person says so', async () => {
    b.last.get({ t: 'bye', why: 'replaced' })
    await b.wait(60_000)
    b.c.wake()
    await b.wait(60_000)
    expect(b.sockets).toHaveLength(1)
    expect(b.c.state.link).toBe('replaced')
    b.c.takeOver()
    await b.wait(0)
    expect(b.sockets).toHaveLength(2)
  })

  test('no such room', async () => {
    const fresh = new Browser()
    fresh.c.start()
    await fresh.wait(0)
    fresh.last.up()
    fresh.last.get({ t: 'no', code: 'no-room' })
    await fresh.wait(60_000)
    expect(fresh.c.state.link).toBe('no-room')
    expect(fresh.sockets).toHaveLength(1)
  })
})
