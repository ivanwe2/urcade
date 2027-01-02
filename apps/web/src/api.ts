import type { GameOption, Lang, Text } from '@urcade/sdk'

export type GameInfo = { id: string; name: Text; players: [number, number]; options: Record<string, GameOption>; on: boolean }
export type Hello = { build: string; games: GameInfo[]; admin: boolean }

export type ModelInfo = {
  name: string | null
  url: string | null
  /** The key itself never comes back from the server. */
  hasKey: boolean
  think: boolean
  /** Set in the server's configuration, so not from here. */
  fixed: boolean
  on: boolean
  last: ({ ok: boolean; ms: number; at: number } & Partial<Trouble>) | null
}
export type Trouble = { why: string; status?: number }
/** Without `key`, the server uses the one it has for this address. */
export type ModelDraft = { url: string; name: string; key?: string | undefined; think: boolean }
export type ModelList = { url: string; models: string[] }

export type Way = 'internet' | 'wifi'

export type Overview = {
  rooms: { code: string; lang: Lang; status: string; game: string | null; people: { name: string; here: 'yes' | 'away' | 'gone'; watching: boolean }[] }[]
  games: { id: string; name: Text; on: boolean }[]
  model: ModelInfo
  address: string | null
  /** For how many seconds we've been waiting for one that phones can use. */
  waiting: number | null
  /** null when the server can't change it from here. */
  way: { now: Way; internet: 'off' | 'starting' | 'on' | 'missing' | 'trouble'; wifi: boolean } | null
  build: string
  sample?: string | null
}

export type AdminCommand =
  | { do: 'look' }
  | { do: 'open'; lang: Lang }
  | { do: 'close'; room: string }
  | { do: 'game'; game: string; on: boolean }
  | { do: 'model'; on: boolean }
  | { do: 'test-model'; lang: Lang }
  | { do: 'model-find' }
  | { do: 'model-list'; url: string; key?: string | undefined }
  | ({ do: 'model-try'; lang: Lang } & ModelDraft)
  | ({ do: 'model-save' } & ModelDraft)
  | { do: 'model-forget' }
  | { do: 'pair' }
  | { do: 'way'; way: Way }

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(35_000),
  })
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { code?: string }).code ?? String(res.status))
  return (await res.json()) as T
}

export const api = {
  hello: () => post<Hello>('/api/hello'),
  claim: (key: string) => post<{ ok: true }>('/api/admin/claim', { key }),
  admin: <T = Overview>(command: AdminCommand) => post<T>('/api/admin', command),
}
