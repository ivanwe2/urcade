import type { GameText, PhoneProps } from '@urcade/ui'
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { text as highest } from './highest/text.ts'
import { text as mafia } from './mafia/text.ts'
import { text as whobot } from './whobot/text.ts'
import { text as truths } from './truths/text.ts'
import { text as quiz } from './quiz/text.ts'

// biome-ignore lint/suspicious/noExplicitAny: every game has a view of its own
type Phone = LazyExoticComponent<ComponentType<PhoneProps<any>>>

/** What phones load for each game, only when it's played. The rules are in index.ts. */
export const screens: Readonly<Record<string, { text: GameText; Phone: Phone }>> = {
  whobot: { text: whobot, Phone: lazy(() => import('./whobot/Phone.tsx')) },
  mafia: { text: mafia, Phone: lazy(() => import('./mafia/Phone.tsx')) },
  highest: { text: highest, Phone: lazy(() => import('./highest/Phone.tsx')) },
  truths: { text: truths, Phone: lazy(() => import('./truths/Phone.tsx')) },
  quiz: { text: quiz, Phone: lazy(() => import('./quiz/Phone.tsx')) },
}
