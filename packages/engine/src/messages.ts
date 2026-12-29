import { z } from '@urcade/sdk'
import type { PhoneView } from './view.ts'

/** What a phone may send. The hub checks every message against this. */
const seat = z.string().regex(/^p\d{1,4}$/)
const lang = z.enum(['bg', 'en'])

export const hostCommand = z.discriminatedUnion('do', [
  z.object({ do: z.literal('choose'), game: z.string().max(40), options: z.record(z.string().max(40), z.string().max(40)).optional() }),
  z.object({ do: z.literal('start') }),
  z.object({ do: z.literal('pause') }),
  z.object({ do: z.literal('resume') }),
  z.object({ do: z.literal('skip'), no: z.int().optional() }),
  z.object({ do: z.literal('end') }),
  z.object({ do: z.literal('lobby') }),
  z.object({ do: z.literal('lang'), lang }),
  z.object({ do: z.literal('lock'), on: z.boolean() }),
  z.object({ do: z.literal('remove'), seat }),
])

export const clientMessage = z.discriminatedUnion('t', [
  /** Go into a room, to watch or to sit down. */
  z.object({ t: z.literal('enter'), room: z.string().max(12) }),
  z.object({ t: z.literal('join'), name: z.string().max(60), avatar: z.string().max(24) }),
  z.object({ t: z.literal('move'), id: z.string().min(1).max(40), no: z.int(), move: z.string().max(40), input: z.unknown() }),
  z.object({ t: z.literal('host'), command: hostCommand }),
  /** What I'd like to play next. */
  z.object({ t: z.literal('wish'), game: z.string().max(40).nullable() }),
  /** The host wants a code that moves a seat to another phone. */
  z.object({ t: z.literal('handover'), seat }),
  /** Another phone uses such a code. */
  z.object({ t: z.literal('claim'), code: z.string().max(16) }),
  /** The host wants a seat for an AI agent. */
  z.object({ t: z.literal('invite') }),
  z.object({ t: z.literal('ping') }),
])
export type ClientMessage = z.infer<typeof clientMessage>

export type ServerMessage =
  | {
      t: 'room'
      view: PhoneView
      /** The address to show in the QR code. null when the hub doesn't know it. */
      address: string | null
      /** There will be one, but phones can't use it yet. */
      waiting: boolean
    }
  | { t: 'ok'; id: string }
  /** Something was refused. `id` is the move's. */
  | { t: 'no'; code: string; id?: string }
  | { t: 'handover'; seat: string; code: string; until: number }
  /** The secret part of the address an AI agent connects to: /mcp/<key> */
  | { t: 'invite'; key: string }
  | { t: 'bye'; why: 'replaced' | 'removed' | 'moved' | 'closed' }
  | { t: 'pong' }
