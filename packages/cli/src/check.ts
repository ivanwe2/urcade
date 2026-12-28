import type { Game } from '@urcade/sdk'
import { checkGame, describeProblem, type Problem } from '@urcade/engine/check'

export type CheckArgs = { ids: string[]; games: number; seed: number; json: boolean }

/** `urcade check [game…] [--games N] [--seed S] [--json]` */
export function parseCheck(args: string[]): CheckArgs | string {
  const out: CheckArgs = { ids: [], games: 200, seed: 1, json: false }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === '--json') out.json = true
    else if (arg === '--games' || arg === '--seed') {
      const n = Number(args[++i])
      if (!Number.isInteger(n) || n < 1) return `${arg} needs a whole number`
      out[arg === '--games' ? 'games' : 'seed'] = n
    } else if (arg.startsWith('-')) return `there is no ${arg}`
    else out.ids.push(arg)
  }
  return out
}

/** Checks games and says what's wrong. Gives back the exit code. */
export function check(all: Readonly<Record<string, Game>>, args: CheckArgs, print: (line: string) => void): number {
  const ids = args.ids.length ? args.ids : Object.keys(all)
  let bad = 0
  for (const id of ids) {
    const game = Object.hasOwn(all, id) ? all[id]! : null
    const started = performance.now()
    let problem: (Omit<Problem, 'check'> & { check: string }) | null
    if (game) problem = checkGame(game, args)
    else {
      problem = {
        check: 'unknown',
        message: `there is no game "${id}"`,
        hint: `Add it to games/index.ts. The games there are: ${Object.keys(all).join(', ')}.`,
        where: { seed: args.seed, players: 0, model: 'on', phase: null },
      }
    }
    if (problem) bad++
    if (args.json) print(JSON.stringify({ game: id, ok: !problem, games: args.games, problem }))
    else if (problem) print(describeProblem(id, problem as Problem))
    else print(`${id}: ${args.games} games, nothing wrong (${((performance.now() - started) / 1000).toFixed(1)} s)`)
  }
  return bad ? 1 : 0
}
