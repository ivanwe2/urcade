import { afterEach, expect, test } from 'bun:test'
import { answers, known } from '../src/known.ts'

const open: { close(): void }[] = []
afterEach(() => {
  for (const s of open.splice(0)) s.close()
})

/** A name server with one name in it. For every other name it says what `otherwise` says. */
async function nameServer(name: string, otherwise: 'no such name' | 'nothing here' | 'broken' | 'silence'): Promise<string> {
  const code = { 'no such name': 3, 'nothing here': 0, broken: 2, silence: 0 }[otherwise]
  const s = await Bun.udpSocket({
    hostname: '127.0.0.1',
    socket: {
      data(socket, q, port, from) {
        const labels: string[] = []
        let at = 12
        while (q[at]) {
          labels.push(q.subarray(at + 1, at + 1 + q[at]!).toString())
          at += q[at]! + 1
        }
        const question = q.subarray(12, at + 5)
        const here = labels.join('.').toLowerCase() === name
        if (!here && otherwise === 'silence') return
        const head = Buffer.from([q[0]!, q[1]!, 0x84, here ? 0 : code, 0, 1, 0, here ? 1 : 0, 0, 0, 0, 0])
        // Points back to the name in the question: an address, for 60 seconds, 192.0.2.7.
        const answer = Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 192, 0, 2, 7])
        socket.send(Buffer.concat(here ? [head, question, answer] : [head, question]), port, from)
      },
    },
  })
  open.push(s)
  return `127.0.0.1:${s.port}`
}

const NAME = 'four-words-like-these.trycloudflare.com'
const ask = (...servers: string[]) => known(NAME, { serversOf: async () => servers, timeoutMs: 200 })

test('the servers that own the name know it', async () => {
  const asked: string[] = []
  const server = await nameServer(NAME, 'no such name')
  const answer = await known(NAME, { serversOf: async (zone) => (asked.push(zone), [server]), timeoutMs: 200 })
  expect(answer).toBe('yes')
  // Never the name itself: a normal DNS server would remember for minutes that it doesn't exist.
  expect(asked).toEqual(['trycloudflare.com'])
})

test('one of them does not know it yet: some phones would not find it', async () => {
  expect(await ask(await nameServer('other.example', 'no such name'))).toBe('no')
  expect(await ask(await nameServer(NAME, 'no such name'), await nameServer('other.example', 'no such name'))).toBe('no')
})

test('only "no such name" is a no. Trouble on our side is not', async () => {
  for (const otherwise of ['nothing here', 'broken', 'silence'] as const) {
    expect(await ask(await nameServer('other.example', otherwise))).toBe('unsure')
  }
  expect(await ask()).toBe('unsure')
  expect(await known(NAME, { serversOf: async () => Promise.reject(new Error('offline')) })).toBe('unsure')
  // One server that can't be reached doesn't spoil what the other one says.
  expect(await ask(await nameServer('other.example', 'silence'), await nameServer(NAME, 'no such name'))).toBe('yes')
})

test('it answers when Urcade answers, and nothing else', async () => {
  const web = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: (req) => (new URL(req.url).pathname === '/healthz' ? new Response('ok') : new Response('', { status: 404 })),
  })
  const other = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('A page of somebody else') })
  const sends = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => Response.redirect(`http://127.0.0.1:${web.port}/healthz`) })
  try {
    expect(await answers(`http://127.0.0.1:${web.port}`)).toBe('yes')
    expect(await answers(`http://127.0.0.1:${other.port}`)).toBe('no')
    expect(await answers(`http://127.0.0.1:${sends.port}`)).toBe('no')
  } finally {
    for (const s of [web, other, sends]) s.stop(true)
  }
  expect(await answers(`http://127.0.0.1:${web.port}`)).toBe('unsure')
})
