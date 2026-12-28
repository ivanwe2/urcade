# Stage 3: Mafia

**Goal:** a whole game of Mafia with the server as narrator, for 6 to 20 people.

**Read first:** [the rules](../games/mafia.md), [model](../model.md)

Details get filled in after the first evening with Who's the Bot, when we know what the platform is missing.

## `mafia-rules` (ork)

**Files:** `internal/games/mafia/`. **Needs:** `gametest`

- [ ] Passes `gametest.Run`. `Leaks` catches another player's role, the wolves' choice and the seer's result
- [ ] The number of wolves for every size from 6 to 20, as in [the table](../games/mafia.md#how-many-wolves)
- [ ] Nobody dies on the first night; the doctor can't protect the same person twice in a row
- [ ] Everyone has something to tap at night, and the night doesn't end early in a way that gives a role away
- [ ] A tie sends nobody out; a dead player's last vote counts once
- [ ] The game ends the moment either side has won, by day or by night
- [ ] A wolf, the seer or the doctor leaving doesn't stop the game

**Done when:** `go test ./internal/games/mafia` passes.

## `mafia-balance` (ork)

**Files:** `internal/games/mafia/balance_test.go`. **Needs:** `mafia-rules`

- [ ] The simulated players from [the rules](../games/mafia.md#how-many-wolves), playing through `Apply`
- [ ] For every size, the village's win rate is within 3 points of the table's range, with both kinds of voting

**Done when:** `go test -run Balance ./internal/games/mafia` passes in under a minute.

## `narrator` (ork)

**Files:** `internal/games/mafia/narrator/`. **Needs:** `llm`, `mafia-rules`

- [ ] Its input is built only from public events. A test fails if a role reaches it before the end
- [ ] Templates in `bg` and `en` for every event, used when the model is off, late, or names a role

**Done when:** `go test ./internal/games/mafia/narrator` passes.

## `mafia-phone` (Claude)

**Files:** `web/src/games/mafia/Phone.tsx`. **Needs:** `mafia-rules`

- [ ] The role shows only while a finger is on the card
- [ ] Night screens have the same brightness and the same number of taps for every role, and no sound
- [ ] The day's vote, the last vote of the dead, the story at the end

**Done when:** Playwright plays a whole game, and nobody can tell a role by looking at someone else's phone from 2 metres.
