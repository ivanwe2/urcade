# Urcade: rules for agents

Self-hosted party games. One TypeScript program on Bun, phones as controllers. Before you write code, read [docs/architecture.md](docs/architecture.md) and the task you're on in [docs/plans/](docs/plans).

## Commands

From the repo root. `./dev` runs a command in a container that has Bun and the browsers, so nothing but Docker is needed. With Bun on your machine, leave it out.

```bash
./dev bun install
./dev bun run test
./dev bun run typecheck
./dev bun run build
./dev bun run new-game liars       # a new game that works at once
./dev bun run check:games whobot   # plays random games and says what's wrong
./dev bun run try whobot           # you and some bots, on http://localhost:8090
./dev bun run shots whobot         # pictures of every phase, in shots/whobot/
./dev bun run build && ./dev bunx playwright test   # real browsers
docker compose up --build          # the real thing, on http://localhost:8080
```

## Rules

1. **The server decides.** A client sends what the player did, never a result, a time or a score.
2. **Rules are pure.** A game uses no clock, network or randomness of its own. Everything comes through `ctx`. The engine is pure too: time comes in as `now`.
3. **A view holds only what that viewer may see.** Don't send a secret and hide it on the screen. That goes for the admin page as well.
4. **Games don't know the hub, and the hub doesn't know any game by name.** `games/index.ts` and `games/screens.ts` are the only places that list them. `test/boundaries.test.ts` checks the imports.
5. **Needing an engine change for one game means the contract is wrong.** Stop and raise it. A feature goes in when two games want it.
6. **The model never decides** rules, points or roles. Player text reaches it as data, its reply is checked before use, and every game finishes with the model off.
7. **Nothing private in the repo or the logs:** no keys, addresses, player names, answers, roles or cookies.
8. **Tests need no network and no real model.**
9. **No new dependency** unless the task names it.
10. **Every text a player sees exists in `bg` and `en`.** Code, comments, commits and docs are in English.

Write the failing test first. One task, one branch, one pull request. Decisions go in [docs/decisions/](docs/decisions), what happened goes in [docs/journal.md](docs/journal.md).

## Adding a game

Read [docs/making-a-game.md](docs/making-a-game.md), all of it. Start with `./dev bun run new-game <id>`, write `RULES.md` before the code, and finish with the list at the end of the guide. A game changes nothing outside its folder, apart from its lines in `games/index.ts` and `games/screens.ts`.

## Who writes what

Sessions, room codes, cookies, limits and anything else about security is written by Claude and read by a person, never handed to ork. So are the contract and the engine. See [docs/workflow.md](docs/workflow.md).
