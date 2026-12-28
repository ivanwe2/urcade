# Stage 1: rooms

**Goal:** two phones and 10 bots sit in one lobby through the public address, and a locked phone comes back to its place.

**Read first:** [architecture](../architecture.md), [security](../security.md), [design](../design.md)

```mermaid
flowchart LR
    contract --> store & lobby
    gametest --> room
    store --> room --> http --> bots
```

ork runs `store` first, together with `llm` and `whobot-rules` from [stage 2](stage-2.md), from [`stage-1.toml`](stage-1.toml). Meanwhile Claude writes `lobby` and starts `room`.

**Most likely to go wrong,** so each has a test below:

1. A phone reconnects in the middle of a phase and shows the previous one.
2. After a restart a timer runs twice, or never.
3. The same person joins from two tabs and takes two seats.
4. The host leaves and nobody can start the game.
5. A slow phone blocks the room for everyone.

## `store` (ork)

**Files:** `internal/platform/store/`

**Provides:**

```go
func Open(path string) (*Store, error) // creates the schema; WAL mode
func (s *Store) Close() error

func (s *Store) Device(ctx context.Context, keyHash [32]byte) (Device, bool, error)
func (s *Store) SaveDevice(ctx context.Context, d Device) error

func (s *Store) CreateRoom(ctx context.Context, r Room) error // ErrCodeTaken
func (s *Store) OpenRooms(ctx context.Context) ([]Room, error)
func (s *Store) CloseRoom(ctx context.Context, roomID string) error // deletes its actions too

func (s *Store) AppendAction(ctx context.Context, roomID string, seq int64, at time.Time, a game.Action) error // ErrSeq
func (s *Store) Actions(ctx context.Context, roomID string) ([]LoggedAction, error) // in order
```

`Device`: key hash, name, character, created, last seen. `Room`: id, code, game id, config, players, seed, created, started. `LoggedAction`: seq, time, action.

- [ ] What's saved reads back the same after `Close` and `Open`, times to the nanosecond
- [ ] A `seq` that's already there, or skips one, gives `ErrSeq` and saves nothing
- [ ] A code in use by an open room gives `ErrCodeTaken`; after `CloseRoom` it's free again
- [ ] `CloseRoom` leaves none of the room's actions in the file
- [ ] Two goroutines writing to different rooms don't get "database is locked"

**Done when:** `go test ./internal/platform/store` passes.

## `room` (Claude)

**Files:** `internal/platform/room/`. **Needs:** `gametest`, `store`

One goroutine owns a room. Everything reaches it through a channel: joins, moves, timers, model replies.

**Provides:** `room.Manager` with `Create`, `ByCode` and `Resume`; `Room` with `Join`, `Act`, `Start` and `Subscribe`

- [ ] An action is saved before its view is sent
- [ ] Reconnecting gets the current view at once, with a `seq` that's never lower than the last one
- [ ] A second tab from the same device takes over the seat and the first one is told
- [ ] 60 seconds without a connection gives the game `Left`; coming back gives `Back`. The host's role moves on by the same clock
- [ ] A phone that doesn't read its messages is disconnected and holds nobody up
- [ ] `Resume` after a kill: same state, open timers set again, overdue ones fired once, open model requests asked again
- [ ] A panic in a game closes that room only

**Done when:** `go test -race ./internal/platform/room` passes, with a fake clock and no `time.Sleep`.

## `http` (Claude)

**Files:** `internal/platform/web/`. **Needs:** `room`

Routes and messages as in [the protocol](../architecture.md#protocol).

- [ ] The device cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, one year. Only its SHA-256 reaches `store`
- [ ] Creating a room needs the host password, compared in constant time
- [ ] Codes: 5 letters without `I`, `L` and `O`, from `crypto/rand`
- [ ] Limits: wrong codes per address and for the whole server, 10 messages a second and 4 KB each per connection
- [ ] A WebSocket with a foreign or missing `Origin` gets 403
- [ ] CSP with scripts only from the server itself, and no inline ones
- [ ] The log of a whole game has no cookie, name, answer or role in it

**Done when:** `go test -race ./internal/platform/web` passes, and Ivan has read the change.

## `lobby` (Claude)

**Files:** `web/src/`. **Needs:** `contract`

- [ ] Opening the link from the QR code goes straight to name and character
- [ ] Lobby: who's here, the code and QR for others, and for the host the game, its options and Start
- [ ] Reconnects by itself with growing pauses, and says so on the screen
- [ ] "Continue here" when the seat is open in another tab
- [ ] Screen Wake Lock during a game, asked for again when the phone wakes
- [ ] `bg` and `en`, with a test that both have the same keys
- [ ] At 360 px wide, nothing scrolls sideways

**Done when:** `npm --prefix web test` and `npm --prefix web run typecheck` pass.

## `bots` (ork)

**Files:** `cmd/bots/`. **Needs:** `http`

`bots -url URL -room CODE -n N -seed S`: N players that join like phones do and play with `game.Bot`.

- [ ] 20 bots finish a game of `highest` against a server started in the test
- [ ] `-drop 0.1` disconnects each bot at random and it comes back
- [ ] Ctrl+C leaves the room cleanly

**Done when:** `go test ./cmd/bots` passes.

## The stage is done when

- [ ] Two real phones and 10 bots are in one lobby through the public address and play `highest` to the end
- [ ] One of the phones is locked for 60 seconds and comes back to the same place
