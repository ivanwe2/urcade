import type { GameOption, Lang, Text } from '@urcade/sdk'

export type GameInfo = { id: string; name: Text; players: [number, number]; options: Record<string, GameOption>; on: boolean }
export type Hello = { build: string; games: GameInfo[]; admin: boolean }

export type Overview = {
  rooms: { code: string; lang: Lang; status: string; game: string | null; people: { name: string; here: 'yes' | 'away' | 'gone'; watching: boolean }[] }[]
  games: { id: string; name: Text; on: boolean }[]
  model: { name: string | null; on: boolean; last: { ok: boolean; why?: string; ms: number; at: number } | null }
  address: string | null
  build: string
  sample?: string | null
}

export type AdminCommand =
  | { do: 'open'; lang: Lang }
  | { do: 'close'; room: string }
  | { do: 'game'; game: string; on: boolean }
  | { do: 'model'; on: boolean }
  | { do: 'test-model' }
  | { do: 'pair' }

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
  overview: async (): Promise<Overview | null> => {
    const res = await fetch('/api/admin')
    return res.ok ? ((await res.json()) as Overview) : null
  },
}
