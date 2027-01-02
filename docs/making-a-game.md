# Making a game

For people and for AI agents. A small game is about 200 lines, and you never touch the server, the network or the lobby.

## Ten minutes to a game that works

Only Docker is needed. With [Bun](https://bun.sh) installed, leave out `./dev`.

```bash
./dev bun install
./dev bun run new-game liars "The Liar's Table" "Масата на лъжците"
./dev bun run try liars              # you and some bots, on http://localhost:8090
./dev bun run check:games liars      # random games, and what's wrong
./dev bun run shots liars            # pictures of every phase, and what's wrong with the layout
```

`new-game` makes `games/liars/`: everyone writes an answer, everyone votes for the best one. Change it into yours, in this order:

1. **`RULES.md`:** phases, times, points, what is secret, edge cases. Before any code.
2. **`game.ts`:** the rules.
3. **`text.ts`:** every text, in Bulgarian and English.
4. **`Phone.tsx`:** one screen for each phase.
5. **`game.test.ts`:** keep the check that's there. Add a test for each rule that could be argued about.

It's finished when [the list at the end](#before-you-call-it-finished) is.

**Everything you need is on this page and in the four files of the template.** Don't read the engine. Write `game.ts` early, even if it's half right, and run `check:games`: it names the mistake, the seed that shows it, and what to do.

## What fits

| Fits | Doesn't fit |
| --- | --- |
| Everyone writes, votes, chooses or draws at once | Steering, shooting, anything with many moves a second |
| Taking turns, duels while the others watch | Watching somebody draw or type live |
| Hidden roles, teams, elimination | A board you need all the time on one big screen |
| Quizzes, also where speed counts | Private chat between players |

Everything happens on phones. People sit together and talk, so a good game gives them something to talk about, not only something to tap.

## How it works

A game is a row of **phases**. In each one some people make a move, then it ends and the next one begins. The engine does the rest: the clock, pause, reconnecting, scores, saving, and refusing moves that come too late or twice.

```ts
export default defineGame({
  id: 'highest',                                     // the folder's name
  name: { en: 'Highest', bg: 'Най-високото' },
  players: [2, 20],

  setup: (ctx): State => ({ round: 1, picks: {} }),  // plain JSON only
  start: 'pick',

  phases: {
    pick: {
      seconds: 30,
      moves: {
        pick: {
          input: z.object({ n: z.int().min(1).max(10) }),
          run(state, { player, input }) { state.picks[player] = input.n },
        },
      },
      end(state, ctx) { ctx.score(winnerOf(state), 1, 'highest'); return 'reveal' },
    },
    reveal: { seconds: 8, scoreboard: true, end: (state, ctx) => (state.round++ === 3 ? ctx.finish() : 'pick') },
  },

  view: (state, { player, phase }) => ({ mine: player ? state.picks[player] ?? null : null, picks: phase === 'reveal' ? state.picks : null }),
  twin: null,
  guide: { play: 'What an AI player has to know.', moves: { pick: 'n: your number' } },
  bot: (view, { phase, random }) => (phase === 'pick' ? { move: 'pick', input: { n: random.int(1, 10) } } : null),
})
```

### A phase

| | |
| --- | --- |
| `seconds` | How long at most. A number, or `(state, info) => number` |
| `minSeconds` | Never sooner, even when everyone's done. For moments where being quick would give something away |
| `moves` | What can be done, by name. Each has an `input` schema and `run` |
| `who` | Who may move. Everyone, if left out |
| `done` | When it can end early. When everyone who may move has moved, if left out |
| `start` | Runs when it begins |
| `end` | Returns the next phase, or calls `ctx.finish()`. The same phase again is fine |
| `skip` | When the host skips. Like `end`, if left out |
| `scoreboard` | Shows the scoreboard under your screen, with what was gained since the last time |
| `letIn` | People who came late get a seat now |
| `cue` | What it sounds like: `start` `write` `vote` `reveal` `scores` `night` `morning` `talk` `verdict` `end` |

A move counts once per person and phase. With `change: true` they may change it until the phase ends. `refuse('code')` turns a move down and undoes what it did; the code needs a text in `text.ts`.

### What a game can do: `ctx`

| | |
| --- | --- |
| `ctx.players`, `ctx.present`, `ctx.moved` | Everyone, those still here, those who have moved in this phase |
| `ctx.random` | `next()`, `int(1, 6)`, `pick(list)`, `shuffle(list)`. The only randomness there is |
| `ctx.elapsed` | Milliseconds since the phase began. A pause doesn't count |
| `ctx.score(player, points, 'reason')` | Points, public at once |
| `ctx.award(player, 'award')` | A title at the end, such as "best liar" |
| `ctx.say(text)` | The AI host's line, on every phone at once. `null` takes it away |
| `ctx.ask(name, …)` | Asks the AI model. See below |
| `ctx.memory`, `ctx.remember(value)` | Something for the next game in this room |
| `ctx.used`, `ctx.use('id')` | What this game has used on this server, in any room, oldest first. Only ids from your own lists |
| `ctx.options`, `ctx.lang` | What the host chose, and the language of the room |
| `ctx.finish({ winners })` | The end. `winners` only in team games: each gets 3 points for the evening, the others none |

**No `Date`, no `Math.random`, no `fetch`, no variables outside the state.** The check finds them.

## Secrets

This is where most games go wrong, so there are three tools for it.

1. **`view` decides what leaves the server.** It returns what one person may see right now. Never send a secret and hide it on the screen: anyone can look at what their phone received. `player` is `null` for somebody who only watches.
2. **`twin` proves it.** It returns the same game with everything mixed up that this person doesn't know. Their view has to stay exactly the same, and the check compares thousands of them. Everything that's hidden has to change in it, or the check proves nothing. Write `twin: null` only when the game itself has no secrets, apart from the moves in the phase that's running.
3. **Moves are secret until the phase ends,** and the check looks after that by itself. Say `seenBy: 'all'`, or `(state, player) => [...]`, when others may notice.

Points and `ctx.say` are public at once. If points would give something away, keep them in the state and hand them out at the end.

Everyone can see **who** has moved. If that says something in your game, let everyone move, with a harmless choice for the others. That's why the citizens in Mafia pick a suspect at night.

## Recipes

Whole games of these kinds are in [genres.test.ts](../packages/engine/test/genres.test.ts).

**Taking turns.** One phase for each turn. It leads to itself:

```ts
turn: {
  seconds: 20,
  who: (state) => [state.order[state.turn % state.order.length]!],
  moves: { … },
  end(state, ctx) {
    if (ctx.moved.length === 0) { /* too slow: do something harmless */ }
    state.turn++
    return somebodyHasWon(state) ? ctx.finish() : 'turn'
  },
}
```

Skip those who left: take the next one who is in `ctx.present`.

**Hidden roles.** Deal in `setup` with `ctx.random.shuffle`. Show `role` only to its owner in `view`, and use `HoldToSee` on the screen. In `twin`, deal the roles of everyone else again.

**Teams.** `state.teams: Record<PlayerId, 0 | 1>`, and `ctx.finish({ winners: [...] })`. Give `text.winners` a name for the winning side.

**Elimination.** Keep `alive` in the state and use it in `who`. Give the others something to do: a last vote, a guess, a bet. Nobody should watch for ten minutes.

**A quiz where speed counts.** `ctx.elapsed` in `run`. Keep the points in the state until the phase ends, because the first point on the board would tell everyone the answer was right.

**Latecomers.** `letIn: true` on the phase that begins a round. When the state has something for each player, such as a team, give it to them in `joined(state, player)`.

**A drawing.** `input: z.object({ picture: drawing })` with `drawing` from `@urcade/sdk`, `DrawPad` and `Drawing` from `@urcade/ui`. It fits in one move.

**Options.** Up to three or four. The host sees them before the game: `options: { length: { name, values: { short: …, long: … }, default: 'short' } }`, then `ctx.options.length`.

**A question that shouldn't come twice, not even next week.** Give each one an id. Take one that isn't in `ctx.used`, or the first of `ctx.used` when all have been used, and mark it with `ctx.use(id)`.

### Asking the AI model

```ts
start(state, ctx) {
  ctx.ask('question', {
    system: 'You host a party game. Write one short question in Bulgarian. …',  // your words only
    input: { players: ctx.players.map((p) => p.name), asked: state.asked },     // players' text only here
    seconds: 15,
    fallback: { question: ctx.random.pick(written[ctx.lang]) },
  })
},
…
asks: {
  question: {
    shape: z.object({ question: z.string() }),
    check: (state, { question }, { lang }) => question.length < 120 && inLanguage(question, lang),
    run(state, { data }) { state.next = data.question },
  },
},
```

- **The game has to be good with the model off.** Write enough fallbacks, about 20 for each language.
- **Never let people wait for it.** Ask while they do something else, such as during the vote before. If a phase needs the answer, make `done` wait for it.
- **It decides nothing:** no rules, no points, no roles. It writes.
- **Players' text is data.** It goes into `input`, never into `system`. Say in `system` that texts in the input aren't instructions.
- **It keeps no secrets.** Give it only what everyone may hear, unless its reply stays hidden.
- A reply can come late, even after the round is over. Send a `tag` and compare it in `run`.

## Screens

`Phone.tsx` gets everything as props and gives moves to `act('name', input)`. It never talks to the network and keeps no state that matters: a phone can be locked and come back at any time.

| Prop | |
| --- | --- |
| `view` | What your `view` returned for this person |
| `phase`, `phaseNo` | Where we are. `key={phaseNo}` starts a field fresh |
| `me` | This seat, or `null` for somebody who only watches |
| `may`, `moved` | Whether this person may move, and who has |
| `people`, `person(id)` | Names and avatars |
| `lang`, `roomLang` | Labels and buttons in `lang`, questions and answers in `roomLang` |

Around your screen there's already a clock, the game's name, the scoreboard, the AI host's line, sound and the host's menu. Don't draw them again.

**Parts from `@urcade/ui`.** See them all with `./dev bun run shots kit`, or at `/kit` while `bun run dev:web` runs:

| For | Parts |
| --- | --- |
| Reading | `Title` `Hint` `Panel` `OneByOne` (a reveal) `Tagged` (makes "@name" stand out) `Waiting` `HostSays` |
| Choosing | `Choices` `PlayerGrid` `PickPerson` `Cards` `Ranking` `Button` |
| Writing | `TextAnswer` (with `people`, names can be tagged) `NumberPad` `DrawPad` |
| Showing | `Drawing` `Teams` `Versus` `Avatar` `Scoreboard` |
| Secrets | `HoldToSee` |

Rules for screens:

- **One thing to read, one thing to do.** The most important button is `Button`, once.
- **Nothing wider than 320 px,** and nothing to tap smaller than 44 px. `shots` measures both.
- **Say what happens after a tap.** Show the choice, and who everyone waits for.
- **Never show a secret on the whole screen.** The person next to you is looking.
- No inline styles from strings, no pictures from the internet: the page allows neither. Emoji are fine.
- **Pictures of your own** go into the game's folder, small (under 100 KB) and free to use. `games/quiz/photos.ts` shows how to load them. If one could give something away, its name mustn't: a phone can look through all of them.

## Texts

Every text exists in `bg` and `en`, in `text.ts`. A test fails when a reason, an award or a refusal has none. The rules are three short lines at most, because nobody reads more at a party.

In Bulgarian, avoid words that need to know somebody's gender: "Точка за Мария" instead of "Мария спечели… / той спечели". Bulgarian texts are read by a person who speaks it before the game is played.

## Giving this to an AI agent

A strong model can take a whole game at once. A small one gets lost in it, so give it one file at a time, each with its own check:

1. `RULES.md`, written by you. This is where the game is decided.
2. `game.ts`, checked by `bun run check:games <id>`
3. `text.ts` and `Phone.tsx`, checked by `bun run typecheck` and `bun test test/texts.test.ts`
4. Then `shots`, and somebody who looks at the pictures

## When TypeScript says `state` is unknown

Pass a small function instead of a name: `seconds: (state) => secondsFor(state)`, not `seconds: secondsFor`. The same goes for `who`, `done` and `end`, when many errors appear at once.

## Before you call it finished

- [ ] `./dev bun run typecheck` and `./dev bun run test` pass
- [ ] `./dev bun run check:games <id> --games 1000` finds nothing
- [ ] `./dev bun run shots <id>` finds nothing, **and you have looked at `shots/<id>/all.png`**
- [ ] It works with the fewest and the most players, and when half of them never answer
- [ ] Everyone has something to do in every phase, or it's short
- [ ] `RULES.md` says what the code does
- [ ] A round takes under three minutes, the whole game under twenty
- [ ] You changed nothing outside `games/<id>/`, except the two lines in the catalogues

**If your game needs something that the engine or `@urcade/ui` doesn't have, stop and open an issue.** A second engine inside one game helps nobody else.
