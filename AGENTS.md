# Urcade: rules for agents

Self-hosted party games. Go server, React client, phones as controllers. Read the stage you're working on in `docs/plans/` and the docs it links before you write code.

## Commands

They work once stage 0 is done. Run them from the repo root.

```bash
go build ./... && go vet ./... && go test ./...
go test -race ./internal/platform/...
npm --prefix web run typecheck
npm --prefix web test
go generate ./...        # TypeScript types from Go
```

## Rules

1. **The server decides.** A client sends what the player did, never a result, a time or a score.
2. **`Apply` is pure.** No clock, network, database or global random. Time comes in as `now`, chance from the seed. It never changes the `State` it was given.
3. **`View` holds only what that viewer may see.** Don't send a secret and hide it in the UI.
4. **Games don't import the platform, and the platform doesn't know any game by name.** The catalogue in `internal/games/games.go` is the one place that lists them.
5. **Needing a platform change for one game means the contract is wrong.** Stop and raise it. A platform feature goes in when two games want it.
6. **The model never decides** rules, points or roles. Player text reaches it as data, and its reply is checked before use. Every game finishes with the model off.
7. **Nothing private in the repo or the logs:** no keys, home addresses, player names, answers, roles or cookies.
8. **Tests need no network and no real model.** Use `net/http/httptest`.
9. **No new dependency** unless the task names it.
10. **Every text a player sees exists in `bg` and `en`.** Code, comments, commits and docs are in English.

Test first: write the failing test, see it fail, then make it pass. One task, one commit.

## Adding a game

1. `internal/games/<id>/`: the five functions of `game.Game`, with a test that calls `gametest.Run`.
2. `web/src/games/<id>/Phone.tsx`. `Screen.tsx` is optional.
3. One line in `internal/games/games.go`.
4. `docs/games/<id>.md`: the rules, before the code.

## Who writes what

Sessions, room codes, cookies, limits and anything else about security is written by Claude and read by a person, never handed to ork. See [docs/workflow.md](docs/workflow.md).
