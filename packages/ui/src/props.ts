import type { Lang, PlayerId } from '@urcade/sdk'

export type Person = { id: PlayerId; name: string; avatar: string; here: 'yes' | 'away' | 'gone'; agent?: boolean }

/**
 * What a game's `Phone.tsx` gets. This is all it needs: it never talks to the network,
 * so other people's games can run in a frame of their own later.
 */
export type PhoneProps<View> = {
  /** What the game's `view` returned for this person. */
  view: View
  phase: string
  /** Counts phases. Good as a React key, to start fresh in each one. */
  phaseNo: number
  /** This seat, or null for someone who only watches. */
  me: PlayerId | null
  /** This seat may make a move in this phase. */
  may: boolean
  /** Who has moved in this phase. */
  moved: readonly PlayerId[]
  people: readonly Person[]
  person(id: PlayerId): Person
  options: Readonly<Record<string, string>>
  /** The language of this phone, for buttons and labels. */
  lang: Lang
  /** The language of the room, for questions and stories. */
  roomLang: Lang
  /** Makes a move. The view changes when the hub says so. */
  act(move: string, input: unknown): void
}
