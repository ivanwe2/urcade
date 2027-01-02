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

/** Files in pictures/, without ".webp". Their names say nothing, because every phone can look through them. */
export type Photo = {
  piece: string
  whole: string
  /** Where the piece is in the whole photo, and how big. All of it from 0 to 1. */
  at: { x: number; y: number; size: number }
}

/** A close-up. Where its photo is from is in pictures/SOURCES.md. */
export type PictureQuestion = Omit<Question, 'wiki'> & { photo: Photo }

export type NumberQuestion = Omit<Question, 'level' | 'right' | 'wrong'> & { answer: number; unit?: string }
