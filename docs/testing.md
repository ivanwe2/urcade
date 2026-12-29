# Tests

Every game goes through the same checks, so a new one can't quietly break what matters. They need no work from the author.

| Check | What it proves |
| --- | --- |
| Same seed, same game | No hidden clock or randomness |
| Random play | No crash, the game always ends, a refused move changes nothing |
| Sizes | Works with the fewest, the most and an odd number of players |
| Model off | The game finishes on fallbacks alone, on silence and on nonsense |
| Bad input | Nothing the schema lets through breaks a move |
| Plain JSON | State and views survive being saved |
| Bots play | Every move of every phase was really tried |
| Secret moves | The game is played twice with one person's move different. Nobody else's view changes before the phase ends, unless the move says `seenBy` |
| Dealt secrets | The game gives a `twin`: itself, with the secrets this viewer shouldn't know shuffled. Both views are identical |

Each check has a deliberately broken game that it must catch. A failure says what to do and prints the seed. `bun run check:games whobot --games 5000` looks harder, and `--json` is for agents.

## Playing alone

`bun run bots --room ABCDE -n 12` puts made-up players in a real room. That's how one person tests a game for 13. `--drop 0.1` makes them lose their connection now and then.

Besides that:

| Check | Where |
| --- | --- |
| Mafia's win rates stay in the expected range | `games/mafia` |
| Killed and resumed mid-round, with the same time left | `packages/engine`, `apps/hub` |
| Imports stay within their part | `test/boundaries.test.ts` |
| Whole games in WebKit and Chromium, 3 phones and 12 bots | `e2e/` |
