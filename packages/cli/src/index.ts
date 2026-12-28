import { games } from '../../../games/index.ts'
import { check, parseCheck } from './check.ts'

const usage = `urcade check [game…] [--games N] [--seed S] [--json]   play random games and look for mistakes`

const [command, ...rest] = process.argv.slice(2)
if (command === 'check') {
  const args = parseCheck(rest)
  if (typeof args === 'string') {
    console.error(`${args}\n\n${usage}`)
    process.exit(2)
  }
  process.exit(check(games, args, console.log))
}
console.error(usage)
process.exit(command ? 2 : 0)
