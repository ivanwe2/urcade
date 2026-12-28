# Architecture

The platform knows about rooms and people. A game knows only its own rules.

```mermaid
flowchart TB
    phones["Phones, up to 20"] --> funnel["Tailscale Funnel<br/>HTTPS and WebSocket"]
    screen["Shared screen, optional"] --> funnel
    funnel --> web
    subgraph bin["One Go binary"]
        web["web: sessions, codes, limits"] --> room["room: one goroutine each,<br/>timers, reconnect"]
        room --> games["games: pure logic"]
        room --> llm["llm: schema, deadline, retry"]
        room --> store["store"]
    end
    llm --> model["Local model<br/>OpenAI-compatible server"]
    store --> db[("SQLite file")]
```

## Decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Server | Go, one binary, SQLite | No separate database or frontend server |
| Client | React, TypeScript, Vite, Tailwind, Motion | Modern and well known. PixiJS only on the shared screen, later |
| Access | Tailscale Funnel through `tsnet`, inside the binary | No domain, no open port. Stop the program and the address is gone |
| Hosting | A small container or VM at home, near the model | Switched on only for the evening |
| Screens | Phones are enough for a whole game; `/screen` is optional | Nobody needs a smart TV |
| Players | 4 to 20 in a room | Usually about 8, sometimes 15 |
| Languages | Bulgarian and English, chosen per room | The study compares them |

**Not now:** accounts with passwords, public rooms for strangers, a mobile app, more than one server, loading games without a rebuild.

## The game contract

> **Proposal.** It gets signed off as the first task of [stage 0](plans/stage-0.md). It compiles and passes `go vet` with Go 1.27.5.

```go
type Game interface {
	Info() Info
	New(players []Player, cfg Config, seed uint64, now time.Time) (State, []Effect)
	Apply(s State, a Action, now time.Time) (State, []Effect, error)
	View(s State, v Viewer) any
	Bot(view json.RawMessage, rng *rand.Rand) (Action, bool)
}

type (
	State    any    // the game's own type; the platform never looks inside
	PlayerID string // a room pseudonym, never the device key
	Lang     string // "bg" or "en"
)

type Player struct {
	ID   PlayerID
	Name string
}

type Config struct {
	Lang    Lang
	Options map[string]string // option id -> chosen value
}

type Info struct {
	ID                     string
	Name                   map[Lang]string
	MinPlayers, MaxPlayers int
	Options                []Option
}

type Option struct {
	ID      string
	Name    map[Lang]string
	Values  []string
	Default string
}

type ActionKind string

const (
	FromPlayer ActionKind = "player" // a move
	FromTimer  ActionKind = "timer"  // a SetTimer ran out; Type is its ID
	FromModel  ActionKind = "model"  // the answer to an AskModel; Type is its ID
	Left       ActionKind = "left"   // gone for longer than the grace period
	Back       ActionKind = "back"
)

type Action struct {
	Kind   ActionKind
	Player PlayerID        // empty for timer and model
	Type   string          // the game's name for the move
	Data   json.RawMessage // for model: {"text": "..."} or {"error": "late"}
}

type Viewer struct {
	Player PlayerID // empty for the shared screen
}

type Effect interface{ effect() }

type SetTimer struct { // the same ID again replaces the timer
	ID string
	At time.Time
}

type AskModel struct {
	ID       string
	System   string
	Input    any             // player text goes here, as data
	Schema   json.RawMessage // what the reply must fit
	Deadline time.Time
}

type PlaySound struct{ ID string }

type Record struct { // one row for the study
	Kind string
	Data any
}

type Finish struct{ Scores map[PlayerID]int }
```

- **`Apply` is pure.** The same actions always give the same game. An error means the move was refused and nothing changed.
- **An `Effect` is a request to the platform.** Its result comes back as an `Action`: a timer that ran out and a reply from the model enter the game the same way a player's move does. So everything is recorded and can be replayed.
- **After a restart** the room replays its recorded actions with their recorded times. Effects are ignored during the replay, except timers that are still open and model requests that never got a reply. A timer that ran out while the server was down fires at once.
- **Every change sends the whole view** to each phone, a few KB. No partial updates.
- **`Bot`** gets the same JSON a phone gets, so it also works from `cmd/bots`, outside the server. `false` means there's nothing to do now.

## Protocol

| Route | Does |
| --- | --- |
| `POST /api/rooms` | Creates a room. Needs the host password |
| `POST /api/rooms/{code}/join` | Takes a seat, with a name and a character |
| `GET /ws?room={code}` | The game's WebSocket. Needs the cookie and a seat |
| `GET /healthz` | For the person who runs it |

JSON messages, one object each. Client to server: `act` with `type` and `data`. Server to client: `room` (who's here, who's host), `view` (with `seq` and the server's `now`, so the phone can show a countdown) and `error` with a code the client translates.

TypeScript types come from the Go types through `go generate`. CI fails when the generated files are out of date.

## Folders

```text
go.mod
cmd/urcade/               the server
cmd/bots/                 bots that join like phones do
cmd/bakeoff/              the blind test of the models
content/                  questions and prepared answers, bg and en
internal/game/            the contract
internal/game/gametest/   the checks every game passes
internal/games/games.go   the catalogue
internal/games/<id>/      one package per game
internal/platform/store/  SQLite
internal/platform/room/   goroutine per room, timers, replay
internal/platform/web/    HTTP, WebSocket, sessions, limits
internal/llm/             the client for the model
internal/study/           study records and export
web/                      Vite and React
web/src/games/<id>/       Phone.tsx and Screen.tsx
```

Three details that are easy to get wrong:

- **`go.mod` has `ignore ./web/node_modules`.** Some npm packages contain Go files, and `./...` would pick them up.
- **`web/embed.go` has the build tag `embed`.** Without it the server reads `web/dist` from disk, so Go builds and tests don't need a frontend build.
- **The catalogue is in `internal/games`, not `internal/game`.** Otherwise the contract would import the games that import it.
