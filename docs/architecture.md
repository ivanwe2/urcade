# Architecture

The hub knows about connections. The engine knows about rooms and people. A game knows only its own rules.

```mermaid
flowchart TB
    phones["Phones and computers, a web page"] --> address["Public address or home Wi-Fi"]
    address --> hub
    subgraph program["One program"]
        hub["hub: sessions, limits, SQLite,<br/>model client"] <--> engine["engine: rooms, seats, phases,<br/>clock, scores"]
        engine <--> games["games: rules"]
    end
    hub --> model["Any OpenAI-compatible model"]
```

| Part | Owns | Never does |
| --- | --- | --- |
| **hub** `apps/hub` | HTTP, WebSocket, sessions, limits, SQLite, model client, public address | Know a game's rules |
| **engine** `packages/engine` | Rooms, seats, roles, phases, clock, scores | Open a socket, read a clock, import Bun or browser APIs |
| **game** `games/<id>` | Rules and screens | Use the clock, the network or its own randomness |

Only plain JSON crosses between them. So a game can later move into a sandbox, and the engine into a browser tab, without a rewrite.

## The engine is one pure function

`step(room, event, now)` gives back the new room and a list of things to do.

- **Events:** join, connect, disconnect, move, host command, alarm, model reply.
- **Things to do:** send a view, wake me at a time, ask the model.

The hub is a thin shell: it turns messages into events, saves the room, then does what the engine asked.

- **Saving:** the room is JSON and is saved after every event, before anyone sees the result. A restart loads it and goes on.
- **The game clock** stops while the host has paused and while the hub is down. Nobody loses a turn to a crash.
- **A room's life:** `lobby → playing ⇄ paused → results → lobby`. It closes 15 minutes after the last person leaves, and everything in it is deleted. Only the numbers of the questions that came up stay, see [decision 11](decisions/0011-used-questions.md).

## Roles

Admin belongs to a **device**, host to a **seat**. In a game both are ordinary players.

| Role | Who | May do |
| --- | --- | --- |
| **Admin** | Whoever runs the server, on any device they pair | Open and close rooms, turn games on or off, model settings and test, see connection quality |
| **Host** | The admin's seat, or whoever has been in the room longest. Passes on after 60 seconds away, and back when they return | Pick the game and options, start, pause, skip, end, lock the room, remove someone, hand a seat to another phone |
| **Player** | Anyone with a seat | Play. Between games, wish for the next one. The host sees it and decides |
| **Watcher** | Late arrivals | See the public view. Gets a seat at the next round when the game lets people in, else in the next game |
| **AI host** | The model | Write questions and stories. No say over rules, points or roles |
| **AI player** | Bots in tests; any agent the host invites, over [MCP](decisions/0009-an-ai-at-the-table.md) | Hold a seat and see only what that seat sees. Never the host |

The admin page never shows roles, answers or votes, because the admin plays too.

## The game contract

Party games are a row of phases: everyone does something, time runs out, something is revealed. The engine runs the phases and a game fills them in.

```ts
export default defineGame({
  id: 'highest', name: { en: 'Highest', bg: 'Най-високото' }, players: [2, 20],
  setup: () => ({ round: 1, picks: {} }),
  start: 'pick',
  phases: {
    pick: {
      seconds: 30,
      moves: { pick: { input: z.object({ n: z.int().min(1).max(10) }),
                       run(state, { player, input }) { state.picks[player] = input.n } } },
      end(state, ctx) { ctx.score(winner(state), 1, 'highest'); return 'reveal' },
    },
    reveal: { seconds: 8, end(state, ctx) { /* next round, or ctx.finish() */ } },
  },
  view: (state, { player, phase }) => ({ round: state.round, mine: state.picks[player] }),
  bot: (view, random) => ({ move: 'pick', input: { n: random.int(1, 10) } }),
})
```

**The engine does this for every game:** time limits and countdown, ending early when everyone present has moved, one move per person and phase (`change: true` lets them change it), refusing moves in the wrong phase, not waiting for people who left, pause, scores, saving.

- **State is plain JSON.** A move gets a copy. Throwing refuses the move and drops the copy.
- **`ctx` is the only way out:** seeded `random`, `score`, `award`, `ask`, `remember`, `use`, `finish`.
- **`ctx.remember`** keeps something for the next time this game is played in the same room, such as questions people wrote that didn't get their turn. It's gone when the room closes.
- **`ctx.use` and `ctx.used`** keep questions from coming back on another evening. The hub keeps that list across rooms, so it takes only ids from the game's own lists, never text from a player.
- **`ctx.ask` needs a `fallback`,** so every game finishes with the model off. The reply comes back checked against its shape, or as the fallback.
- **`ctx.say`** is the AI host's line, on every phone at once.
- **`letIn`** on a phase gives seats to people who came late.
- **`ctx.elapsed`** says how long the phase has been running, for quizzes.
- **`guide`** explains the game to AI agents, in English.
- **A move's schema is used four times:** validation, TypeScript types, bad input in tests, and tool descriptions for AI players.

This fits party games. Fast action games, with many moves a second, would need a second mode.

A mistake in a game's code never takes the room down: a broken move is refused, a broken phase ends the game, and everyone is back in the lobby.

## Scores

Every game gets the scoreboard from the engine: a ranking after each round, a podium and awards after each game, and one board for the evening. For the evening a game counts by place: 5, 3, 2, then 1 for everyone else who finished. In team games each winner gets 3 and the others nothing.

Points are public the moment they're given. A game with secrets gives them only at the end.

## Messages

JSON over one WebSocket, one object each.

| Client sends | Server sends |
| --- | --- |
| `enter` (room code) | `room`: everything this phone may see, and the public address, or that one is on its way |
| `join` (name, avatar) | `ok` for a move, `no` with a code the phone translates |
| `move` (own id, phase number, name, input) | `handover`: a one-time code for the host |
| `wish` (a game, or none), `host` (command), `handover`, `claim`, `ping` | `bye` with a reason: replaced by another tab, moved, removed, closed |

- Every change sends the whole view, a few KB. Reconnecting is `enter` and one view.
- `POST /api/hello` comes first. It gives a new phone its cookie and says which version of the page the hub has, so an old page reloads itself.
- A move carries its own id, so one sent twice counts once. It carries its phase, so a tap that arrives late is refused, not counted in the next phase.

## Folders

```text
apps/hub/         the server
apps/web/         the page: join, lobby, host menu, scoreboard, admin
apps/desktop/     the program people download: starts the hub, the tunnel and the browser
packages/sdk/     defineGame, checkGame, the types a game uses
packages/engine/  rooms, seats, phases, clock, scores
packages/ui/      buttons, player grid, vote list, card, scoreboard
packages/cli/     urcade check, urcade bots
games/<id>/       one folder per game
games/index.ts    the catalogue: rules
games/screens.ts  the catalogue: what phones load
e2e/              the riskiest moments, in WebKit and Chromium
```
