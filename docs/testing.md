# Tests

Every game goes through the same checks, so a new one can't quietly break what matters.

| Check | What it proves | Where |
| --- | --- | --- |
| Replay | The same actions give the same game | `gametest` |
| Random play, 10,000 games | No panic, the game always ends, a refused move changes nothing | `gametest` |
| Leaks | No player's view has another's secret, such as a role or who the bot is | `gametest` |
| Sizes | Works with the fewest, the most and an odd number of players | `gametest` |
| Model off | The game finishes when every model request fails | `gametest` |
| Balance | Mafia's win rates stay in the expected range | `internal/games/mafia` |
| Restart | The server is killed mid-round and the round goes on | `internal/platform/room` |
| Real browsers | Playwright with 3 phones and 12 bots plays a whole game | `web/e2e` |

`go test -short` runs 200 random games instead of 10,000.

## `gametest`

```go
package gametest

type Options struct {
	Games int // random games over all sizes; 0 means 10,000
	// Leaks says what this viewer must not be able to read in this state.
	Leaks func(s game.State, v game.Viewer, view json.RawMessage) error
}

func Check(g game.Game, o Options) error // the first broken check, by name
func Run(t *testing.T, g game.Game, o Options)
```

`Check` is separate so the checks can be tested themselves: each has a deliberately broken game that it must catch.

## Playing alone

`cmd/bots` puts as many made-up players as you like in a real room. That's how one person tests a game for 15:

```bash
go run ./cmd/bots -url http://localhost:8080 -room ABCDE -n 14
```
