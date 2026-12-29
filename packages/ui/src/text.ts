import type { Lang, Text } from '@urcade/sdk'

/** The texts a game gives to the screens around it. */
export type GameText = {
  name: Text
  /** One line for the lobby. */
  about: Text
  /** Three short lines at most. */
  rules: Record<Lang, readonly string[]>
  /** For every `reason` in `ctx.score`. */
  reasons: Record<string, Text>
  /** For every `ctx.award`. */
  awards: Record<string, Text>
  /** For every `refuse` of the game itself. */
  refused?: Record<string, Text>
  /** For `finish({ winners })`: what the winning team is called, from the last view. */
  winners?: (view: unknown) => Text
}
