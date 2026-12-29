// An evening that gets interrupted, for the trials of what we hand out: the container and the download.
import { games } from '../games/index.ts'
import { Bot, startBots } from '../packages/cli/src/bots.ts'

/** The browser of whoever runs the server. */
export class AdminPage {
  readonly hub: string
  cookie = ''
  constructor(hub: string) {
    this.hub = hub
  }

  async post(path: string, body: unknown): Promise<any> {
    const res = await fetch(this.hub + path, { method: 'POST', headers: { origin: this.hub, 'content-type': 'application/json', cookie: this.cookie }, body: JSON.stringify(body) })
    this.cookie = res.headers.get('set-cookie')?.split(';')[0] ?? this.cookie
    return res.json()
  }

  /** The secret part of the link from the log. */
  async claim(key: string | undefined): Promise<void> {
    await this.post('/api/hello', {})
    const answer = await this.post('/api/admin/claim', { key })
    if (!answer.ok) throw new Error(`the link doesn't work: ${JSON.stringify(answer)}`)
  }
}

export async function until(what: string, seconds: number, ok: () => unknown): Promise<void> {
  const end = Date.now() + seconds * 1000
  while (!(await ok())) {
    if (Date.now() > end) throw new Error(`waited ${seconds} seconds in vain: ${what}`)
    await Bun.sleep(50)
  }
}

/** Five play, `happens` in the middle of the game, and all five finish it. Says for how many seconds the server was away. */
export async function interrupted(admin: AdminPage, happens: () => unknown): Promise<string> {
  const { hub } = admin
  const { room } = await admin.post('/api/admin', { do: 'open', lang: 'en' })
  const pause = [200, 900] as const
  // The host's seat belongs to the admin's phone, and it plays along like everyone else.
  const host = new Bot({ url: hub, room, name: 'Host', avatar: 'owl', seed: 1, games, pause }) as any
  host.cookie = admin.cookie
  await host.start()
  await until('the host has a seat', 10, () => host.view?.you)
  const bots: Bot[] = [host, ...(await startBots({ url: hub, room, count: 4, drop: 0, seed: 2 }, games, pause))]
  try {
    await until('everyone is in', 15, () => host.view.people.length === 5)
    host.send({ t: 'host', command: { do: 'choose', game: 'truths', options: {} } })
    host.send({ t: 'host', command: { do: 'start' } })
    await until('the third phase', 90, () => host.view.play?.phaseNo >= 3)
    const was = host.view
    const gone: string[] = []
    for (const b of bots) void b.done.then((why) => gone.push(why))

    const t = Date.now()
    host.view = null
    await happens()
    await until('the host is back', 20, () => host.view)
    const away = ((Date.now() - t) / 1000).toFixed(1)
    if (host.view.play?.game !== 'truths' || host.view.play.phaseNo < was.play.phaseNo) throw new Error(`the game was lost: ${host.view.status}`)
    await until('the end of the game', 300, () => host.view.status === 'results')
    if (gone.length) throw new Error(`somebody was sent away: ${gone}`)
    const seats = (view: any) => view.people.map((p: any) => `${p.id} ${p.name}`).sort().join()
    if (seats(host.view) !== seats(was)) throw new Error('not everyone kept their seat')
    if (host.view.results.board.length !== 5) throw new Error('somebody is missing from the scores')
    return away
  } finally {
    for (const b of bots) b.stop()
    await admin.post('/api/admin', { do: 'close', room })
  }
}

/** Runs the checks one after the other and says how each went. False when one of them failed. */
export async function trial(checks: (() => Promise<string>)[]): Promise<boolean> {
  let well = true
  for (const check of checks) {
    try {
      console.log(`ok    ${await check()}`)
    } catch (e) {
      well = false
      console.log(`WRONG ${(e as Error).message}`)
    }
  }
  return well
}
