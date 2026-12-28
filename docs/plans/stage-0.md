# Stage 0: foundation

**Goal:** the contract is agreed and tested, and a phone on mobile data opens a page from the server.

**Read first:** [architecture](../architecture.md), [testing](../testing.md), [security](../security.md)

**Who:** Claude, without ork. `funnel` is together with Ivan.

## 1. `contract`

**Files:** `go.mod`, `internal/game/game.go`, `LICENSE`

- [ ] `go.mod`: module `github.com/ivanwe2/urcade`, Go 1.27, `ignore ./web/node_modules`
- [ ] `game.go` as in [the contract](../architecture.md#the-game-contract), with a doc comment on every exported name
- [ ] `LICENSE`: MIT
- [ ] **Ivan reads the contract and approves it.** Nothing below starts before that

**Done when:** `go vet ./...` is clean and the contract is approved.

## 2. `gametest`

**Files:** `internal/game/gametest/gametest.go`, `gametest_test.go`

**Provides:** `Check(g game.Game, o Options) error` and `Run(t, g, o)`, as in [testing](../testing.md#gametest)

- [ ] For each check, first a deliberately broken game in `gametest_test.go` and a test that `Check` returns an error naming that check:
  - `replay`: a game that uses the global random
  - `mutates`: an `Apply` that changes the old state, or changes something and returns an error
  - `never ends`: a game with no `Finish`
  - `leak`: a view with another player's secret
  - `size`: a panic with an odd number of players
  - `model off`: a game that waits forever for the model
- [ ] The checks themselves
- [ ] A failure prints the seed, so the same game can be run again

**Done when:** `go test ./internal/game/...` passes, and the full 10,000 games take less than 30 seconds for the example game.

## 3. `example`

**Files:** `internal/games/highest/highest.go`, `highest_test.go`, `internal/games/games.go`, `games_test.go`

A tiny game to prove the contract: 3 rounds, everyone picks a number from 1 to 10 in secret, and the highest number nobody else picked scores a point. It has a timer, a secret and an end. It's only offered in development.

**Provides:** `games.All() []game.Game` and `games.ByID(id string) (game.Game, bool)`

- [ ] `highest` passes `gametest.Run`, with a `Leaks` that catches somebody else's number before the reveal
- [ ] A test that every folder in `internal/games` is in the catalogue and that IDs don't repeat

**Done when:** `go test ./internal/games/...` passes. If `highest` needed something the contract doesn't have, go back to task 1.

## 4. `skeleton`

**Files:** `cmd/urcade/main.go`, `internal/deps/deps.go`, `web/`, `web/embed.go`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.gitignore`

- [ ] Dependencies now, since ork's orders can't run `go get`: `modernc.org/sqlite`, `github.com/coder/websocket`, `tailscale.com`. Keep them with blank imports in `internal/deps/deps.go` under the build tag `deps`, because `go mod tidy` drops what nothing imports
- [ ] `web/`: Vite, React, TypeScript, Tailwind, Motion, with the scripts `dev`, `build`, `test` and `typecheck`
- [ ] `web/embed.go` under the build tag `embed`. Without the tag the server reads `web/dist` from disk
- [ ] `cmd/urcade` serves the page and `/healthz`, and shuts down cleanly on Ctrl+C
- [ ] TypeScript types from Go through `go generate`, with a check in CI that they're up to date
- [ ] CI: `go build`, `go vet`, `go test -race -short`, `govulncheck`, then `npm ci`, `typecheck`, `test`, `build`, `npm audit`

**Done when:** CI is green, and `go build -tags embed ./cmd/urcade` gives one file that serves the page.

## 5. `funnel`

**Files:** `cmd/urcade/main.go`, `internal/platform/web/listen.go`, `docs/hosting.md`

- [ ] In Tailscale's admin console: HTTPS on, and Funnel allowed for this machine
- [ ] `tsnet` with `ListenFunnel` on port 443, behind the flag `-funnel`. Without it the server listens on `localhost:8080`
- [ ] The auth key comes from the environment and `tsnet`'s state folder is outside the repo
- [ ] Container without root. The firewall allows Tailscale and the model's port, nothing else on the home network
- [ ] Log what `ipn.FunnelConn.Src` says for a phone on mobile data, and write the answer in [security](../security.md#to-verify-in-stage-0)
- [ ] `docs/hosting.md`: how to set this up from nothing, with no address of ours in it

**Done when:** a phone with Wi-Fi off opens the page over HTTPS, and stopping the program makes the address stop answering.
