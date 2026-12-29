import { games } from '../../../games/index.ts'
import { parseBots, startBots } from './bots.ts'
import { check, parseCheck } from './check.ts'

const usage = `urcade check [game…] [--games N] [--seed S] [--json]
    Plays random games and looks for mistakes.

urcade bots --room CODE [-n N] [--url URL] [--drop P] [--seed S]
    Made-up players join a room and play along. --drop 0.1 loses the connection now and then.`

const [command, ...rest] = process.argv.slice(2)
if (command === 'check') {
  const args = parseCheck(rest)
  if (typeof args === 'string') {
    console.error(`${args}\n\n${usage}`)
    process.exit(2)
  }
  process.exit(check(games, args, console.log))
}
if (command === 'bots') {
  const args = parseBots(rest)
  if (typeof args === 'string') {
    console.error(`${args}\n\n${usage}`)
    process.exit(2)
  }
  const bots = await startBots(args, games)
  console.log(`${bots.length} bots are on their way into ${args.room}. Ctrl+C sends them home.`)
  process.once('SIGINT', () => bots.forEach((b) => b.stop()))
  const ends = await Promise.all(bots.map((b) => b.done))
  console.log(`They are gone: ${[...new Set(ends)].join(', ')}`)
  process.exit(0)
}
console.error(usage)
process.exit(command ? 2 : 0)
