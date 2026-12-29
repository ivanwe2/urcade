import { games, langOf, optionsOf, parse, run, stop, TestTable } from './table.ts'

const usage = `bun run try <game> [-n PLAYERS] [--lang bg|en] [--options a=b,c=d] [--port 8090]
    You and some bots in one room. The game starts as soon as you sit down.`

const { game, flags } = parse(process.argv.slice(2), ['-n', '--lang', '--options', '--port'], usage)
if (!games[game]) stop(`There is no "${game}". There are: ${Object.keys(games).join(', ')}`, usage)

console.log('Building the pages…')
await run('bun', 'run', 'build')
const table = new TestTable(game, langOf(flags), Number(flags.port ?? 8090))
const players = Math.min(games[game].players[1], Math.max(games[game].players[0], Number(flags.n ?? games[game].players[0])))
console.log(`\nOpen this, and type a name:\n\n  ${table.url}/r/${table.code}\n\n${players - 1} bots come in after you. Ctrl+C ends it.`)

process.once('SIGINT', async () => {
  await table.end()
  process.exit(0)
})

while (table.room.seats.length === 0) await Bun.sleep(200)
await table.seatBots(players - 1, [1500, 6000])
table.start(optionsOf(flags))

let told = 0
for (;;) {
  await Bun.sleep(500)
  for (const line of table.broke.slice(told)) console.error(line)
  told = table.broke.length
  if (!table.hub.rooms.peek(table.code)) break
}
await table.end()
process.exit(0)
