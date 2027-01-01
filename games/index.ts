import type { Game } from '@urcade/sdk'
import highest from './highest/game.ts'
import mafia from './mafia/game.ts'
import whobot from './whobot/game.ts'
import truths from './truths/game.ts'
import quiz from './quiz/game.ts'

/** Every game there is. The one place that knows them by name. */
export const games: Readonly<Record<string, Game>> = { whobot, mafia, highest, truths, quiz }
