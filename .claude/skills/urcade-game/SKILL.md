---
name: urcade-game
description: Make or change a game for Urcade, the party games on phones. Use when asked to add a game, change a game's rules or screens, or find out why a game's checks fail.
---

# Making a game for Urcade

Read `docs/making-a-game.md` first. It has the contract, recipes for each kind of game, and the list a finished game has to pass. `games/highest` is the smallest game, `games/whobot` uses everything.

1. If the idea leaves something open that changes the game (who wins, what's secret, how long), ask. Otherwise decide, and write it down in `RULES.md`.
2. `./dev bun run new-game <id> "Name" "Име"`, then write `RULES.md` before any code.
3. `game.ts`, then `./dev bun run check:games <id>` until it finds nothing. It says what to do about each problem.
4. `text.ts` in Bulgarian and English, then `Phone.tsx` from the parts in `@urcade/ui`.
5. `./dev bun run shots <id>`, then **open `shots/<id>/all.png` and look at it**: overlaps, cut-off words, empty screens, secrets in plain sight.
6. The list at the end of the guide.

Don't read `packages/`: the guide and the template have everything. Write early, and let the check say what's wrong.

Never change `packages/` or `apps/` for one game. If it can't be done without that, stop and say what's missing.
