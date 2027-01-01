export const topics = ['tech', 'science', 'places', 'history', 'screen', 'music', 'play', 'life', 'words', 'art'] as const
export type Topic = (typeof topics)[number]

/** 1 is what most people at the table know, 3 is what one of them might. Also what it's worth. */
export type Level = 1 | 2 | 3

export type Question = {
  /** Never changes and is never given to another question: the server remembers it. Small letters, digits and "-". */
  id: string
  level: Level
  ask: string
  right: string
  wrong: readonly [string, string, string]
  /** One sentence for after the answer. */
  note?: string
  /** The page in Wikipedia that says so, such as "en:Bluetooth". For whoever wants to check. */
  wiki: string
}

export type NumberQuestion = Omit<Question, 'level' | 'right' | 'wrong'> & { answer: number; unit?: string }
