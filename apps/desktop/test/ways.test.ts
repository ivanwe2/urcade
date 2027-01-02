import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Door, Way } from '../../hub/src/server.ts'
import type { TunnelState } from '../src/tunnel.ts'
import { Ways } from '../src/ways.ts'

let log: string[]
let ways: Ways
let home: string | null
let saved: Way | null
let refused: string[]

/** Doors, tunnel and network that only write down what happens. */
function make(): Ways {
  const tunnel = {
    state: 'off' as TunnelState,
    start(port: number) {
      this.state = 'starting'
      log.push(`tunnel to ${port}`)
    },
    async stop() {
      if (this.state !== 'off') log.push('tunnel stops')
      this.state = 'off'
    },
  }
  return new Ways({
    port: 8080,
    tunnel,
    listen(at): Door {
      if (refused.includes(`${at.hostname}:${at.port}`)) throw new Error('in use')
      const url = `http://${at.hostname}:${at.port || 5000}`
      log.push(`open ${url}${at.from ? ` for ${at.from}` : ''}`)
      return { url, close: async () => void log.push(`close ${url}`) }
    },
    show: async (url) => void log.push(`address ${url}`),
    findHome: async () => home,
    saved: () => saved,
    save: (way) => void (saved = way),
  })
}
beforeEach(() => {
  log = []
  home = '192.168.1.5'
  saved = null
  refused = []
  ways = make()
})
afterEach(() => ways.stop())
const since = () => log.splice(0)

test('at first over the internet: only this computer has a door, for the tunnel', async () => {
  await ways.start()
  expect(since()).toEqual(['open http://127.0.0.1:5000 for cloudflare', 'tunnel to 5000', 'address null'])
  expect(ways.show()).toEqual({ now: 'internet', internet: 'starting', wifi: true })
  await ways.look()
  expect(since()).toEqual([])
})

test('to the Wi-Fi and back. The next start remembers it', async () => {
  await ways.start()
  since()
  await ways.set('wifi')
  expect(since()).toEqual(['tunnel stops', 'close http://127.0.0.1:5000', 'open http://192.168.1.5:8080', 'address http://192.168.1.5:8080'])
  expect(ways.show()).toEqual({ now: 'wifi', internet: 'off', wifi: true })
  await ways.set('wifi')
  expect(since()).toEqual([])
  const next = make()
  await next.start()
  expect(since()).toEqual(['open http://192.168.1.5:8080', 'address http://192.168.1.5:8080'])
  await ways.set('internet')
  expect(since()).toEqual(['close http://192.168.1.5:8080', 'open http://127.0.0.1:5000 for cloudflare', 'tunnel to 5000', 'address null'])
})

test('the computer gets another address, or loses the network', async () => {
  await ways.start()
  await ways.set('wifi')
  since()
  home = '10.0.0.9'
  await ways.look()
  expect(since()).toEqual(['close http://192.168.1.5:8080', 'open http://10.0.0.9:8080', 'address http://10.0.0.9:8080'])
  home = null
  await ways.look()
  expect(since()).toEqual(['close http://10.0.0.9:8080', 'address null'])
  expect(ways.show().wifi).toBe(false)
  home = '10.0.0.9'
  await ways.look()
  expect(since()).toEqual(['open http://10.0.0.9:8080', 'address http://10.0.0.9:8080'])
})

test('somebody else has the port on the Wi-Fi: another one', async () => {
  refused = ['192.168.1.5:8080']
  await ways.start()
  since()
  await ways.set('wifi')
  expect(since()).toContain('address http://192.168.1.5:5000')
})

test('tapped back and forth quickly: the last tap counts, one thing at a time', async () => {
  await ways.start()
  since()
  await Promise.all([ways.set('wifi'), ways.set('internet'), ways.set('wifi'), ways.look()])
  expect(ways.show().now).toBe('wifi')
  const doors = new Set<string>()
  for (const line of since()) {
    const [what, url] = line.split(' ')
    if (what === 'open') doors.add(url!)
    if (what === 'close') doors.delete(url!)
    expect(doors.size).toBeLessThan(2)
  }
  expect([...doors]).toEqual(['http://192.168.1.5:8080'])
})

test('stopping closes everything', async () => {
  await ways.start()
  since()
  await ways.stop()
  expect(since()).toEqual(['tunnel stops', 'close http://127.0.0.1:5000'])
})
