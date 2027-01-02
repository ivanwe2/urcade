import { art } from './art.ts'
import { history } from './history.ts'
import { life } from './life.ts'
import { music } from './music.ts'
import { numbers } from './numbers.ts'
import { pictures } from './pictures.ts'
import { places } from './places.ts'
import { play } from './play.ts'
import { science } from './science.ts'
import { screen } from './screen.ts'
import { tech } from './tech.ts'
import type { Question, Topic } from './types.ts'
import { words } from './words.ts'

export const bank: Readonly<Record<Topic, readonly Question[]>> = { tech, science, places, history, screen, music, play, life, words, art }
export { numbers, pictures }
