# Stage 2: Who's the Bot

**Goal:** a whole game from start to end on real phones, with the model that's hardest to spot.

**Read first:** [the rules](../games/whobot.md), [model](../model.md), [study](../study.md), [design](../design.md)

```mermaid
flowchart LR
    contract --> llm & questions
    gametest --> rules["whobot-rules"]
    llm & questions --> bakeoff
    rules --> study["study-log"]
    store --> study
    rules & lobby --> phone["whobot-phone"] --> screen["whobot-screen"]
```

**Most likely to go wrong,** so each has a test below:

1. The view gives the bot away: a field, the order, or an answer that arrives at a different moment.
2. The model answers after the phase has ended.
3. Too few people answer and the round can't be played.
4. The bot's answer is the same as a person's.
5. Answers from someone who said "without recording" end up in the study.

## `whobot-rules` (ork)

**Files:** `internal/games/whobot/`. **Needs:** `gametest`

Questions come in through the constructor, so the tests use their own: `whobot.New(questions []Question) game.Game`, where `Question` has an id, a kind, a text per language and 3 prepared answers per language.

Moves: `answer` with `text`, `vote` with `bot`, `sure` and `favourite`, and `ready`. Options: `mode` is `fair` (default) or `tricky`.

- [ ] Passes `gametest.Run`. `Leaks` catches, before the reveal: which answer is the bot's, who wrote what, and whether the model has answered yet
- [ ] With 4 to 6 answers all are shown; with more, 6 are, and over 8 rounds nobody is shown more than once more than anybody else who always answered
- [ ] Exactly one shown answer is the bot's, and its place is even over 7,000 seeds
- [ ] Points in both modes, as in [the table](../games/whobot.md#points)
- [ ] Refused: an answer over 80 characters or empty, a vote for yourself, a second vote, a move in the wrong phase
- [ ] Every row of [the edge cases](../games/whobot.md#edge-cases)
- [ ] `Record` for every round and vote, with the fields in [the study](../study.md#whats-recorded)

**Done when:** `go test ./internal/games/whobot` passes.

## `llm` (ork)

**Files:** `internal/llm/`. **Needs:** `contract`

**Provides:**

```go
type Client struct {
	BaseURL, Key, Model string
	HTTP                *http.Client
}

type Request struct {
	System    string
	Input     any             // sent as JSON, in a message of its own
	Schema    json.RawMessage // response_format: json_schema
	MaxTokens int
}

var ErrLate, ErrEmpty, ErrShape error

func (c *Client) Ask(ctx context.Context, r Request) (json.RawMessage, error)
```

- [ ] The deadline is `ctx`'s, and covers the second try too
- [ ] One more try after an empty reply, one that isn't JSON or a 5xx; none after a 4xx
- [ ] A reply cut off by `MaxTokens` is `ErrShape`
- [ ] The key and the player's text are never in an error

**Done when:** `go test ./internal/llm` passes.

## `questions` (Claude and Ivan)

**Files:** `content/questions.json`, `content/content.go`, `content_test.go`. **Needs:** `contract`, and the decision on family or 18+

- [ ] 60 questions, 15 of each kind, in `bg` and `en`
- [ ] 3 prepared answers per question and language, up to 80 characters, that sound like a person
- [ ] A test for the counts, the lengths, missing languages and repeated ids
- [ ] Ivan reads the Bulgarian ones aloud

**Done when:** `go test ./content/...` passes and Ivan is happy with them.

## `bakeoff` (ork)

**Files:** `cmd/bakeoff/`. **Needs:** `llm`, `questions`

`bakeoff ask` collects answers from each model in `models.json`. `bakeoff play` shows them one question at a time among human ones, in the terminal, without saying which model it is. `bakeoff report` gives the share found per model and language.

- [ ] The order of models and answers comes from a seed
- [ ] It can be stopped and continued
- [ ] Human answers and results are written outside the repo

**Done when:** `go test ./cmd/bakeoff` passes. Then [free the GPU](../workflow.md#the-gpu-is-shared), play it, and write the chosen model in [model.md](../model.md).

## `study-log` (ork)

**Files:** `internal/study/`. **Needs:** `whobot-rules`, `store`

**Provides:** `study.Log` with `Consent(player, bool)`, `Save(roomID, game.Record)`, `Delete(pseudonym)` and `Expire(now)`

- [ ] Without consent nothing about that person is saved: no vote, answer or pseudonym. The round's other votes stay
- [ ] Text is saved only with its own permission, and `Expire` deletes it after 90 days
- [ ] The pseudonym can't be worked out from the device key or the name
- [ ] A restart in the middle of a round doesn't save it twice

**Done when:** `go test ./internal/study` passes.

## `whobot-phone` (Claude)

**Files:** `web/src/games/whobot/Phone.tsx`, `web/e2e/`. **Needs:** `whobot-rules`, `lobby`

- [ ] Consent on joining, with both choices equally easy to tap
- [ ] Writing: a counter, and the field stays visible above the keyboard on iPhone and Android
- [ ] Voting with one hand: bot, how sure, favourite. Your own answer is marked and can't be tapped
- [ ] Reveal: answers turn over one by one, the bot's last. Without motion if the phone asks for it
- [ ] The countdown uses the server's `now`, not the phone's clock
- [ ] Playwright: 3 phones and 12 bots play a whole game, once with the model off

**Done when:** Playwright passes and it looks right on Ivan's phone.

## `whobot-screen` (Claude)

**Files:** `web/src/games/whobot/Screen.tsx`. **Needs:** `whobot-phone`

- [ ] The question and time, the answers, the reveal, the ranking. Readable from 3 metres
- [ ] The game plays the same without it

**Done when:** Playwright passes. This is the first thing to cut if time runs short.

## The stage is done when

The rehearsal in the [roadmap](../roadmap.md#the-rehearsal-passes-if) passes.
