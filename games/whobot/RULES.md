# Who's the Bot

> Reviewed after the first game with people, on 30 December 2026.

4 to 20 players. Everyone answers the same question, and so does the model. Then you look for its answer.

## Two waves of questions, one round each

1. **From the people:** before the first round everyone writes one question for the group. All of them are played, up to 8, in random order. With more than 8 people the rest wait for the next game in this room.
2. **From the bot:** 4 more, written by the model, which by then has seen what this group asks and answers.

6 people play 10 rounds, 8 or more play 12: at most about 27 minutes, usually less. A short game has up to 4 and 2.

## Phases

| Phase | Time | What happens |
| --- | --- | --- |
| `prepare` | 60 s | Rules in three lines. Everyone writes a question and, if they like, a no-go topic. Skipping is fine |
| `mix` | 5 to 20 s | The rules again, while the bot looks through the questions for no-go topics |
| `write` | 60 s | Everyone answers in up to 80 characters |
| `vote` | 45 s | Up to 6 human answers and exactly 1 from the bot, shuffled. Pick the bot and your favourite. Meanwhile the model prepares the next round |
| `reveal` | 15 s | Answers turn over one by one, the bot last, with who fell for what and who wrote the question |
| `scores` | 11 s | The scoreboard, and the bot's comment on the round |
| `toofew` | 5 s | Instead of a vote, when fewer than 3 people answered |

A phase ends early when everyone's done. If the bot is still writing, the round waits for it, and nobody can tell.

## Points

| | Fair mode (default) | Tricky mode |
| --- | --- | --- |
| You found the bot | +2 | +2 |
| Someone's favourite is your answer | +1 per vote | +1 per vote |
| Someone thought you were the bot | 0 | +1 per vote |

**Awards:** best detective, crowd favourite, most robotic human. Shared by two at most.

## The bot

- **Tone: full roast.** It teases people by name and uses their earlier answers against them, never the same person twice in a row. It goes after what people say and do in the game, not looks, health or family. Cheeky and adult, never vulgar. A gentler tone is a room option.
- **No-go topics** are anonymous and only the model sees them. It avoids them and quietly swaps out a person's question that hits one.
- **It's the host too.** After each round it comments on what just happened, and after the last one it gives a toast. It writes while the answers turn over, so nobody waits, and it speaks only with the scores, so it spoils nothing. When it's late or off, a written line that fits the round is used.
- **It quotes only what everyone has seen.** In a big group not every answer is shown, and those stay between their authors and the server.
- **Flavours:** mixed, about us, would you rather, confess, imagine. No factual questions: the model gives itself away at once.
- **People's questions** are up to 120 characters. The author stays hidden until the reveal and answers like everyone else.

## Latecomers

They get in when the next question starts.

## Rules that keep it fair

- **An AI in a seat (🤖) is a player, not the bot.** Whoever takes its answer for the bot's gets nothing.
- **More than 6 players:** authors take turns, so everyone is shown about equally often. Everyone always votes.
- **No small giveaways:** every answer loses its final full stop, capital first letter, curly quotes and long dashes.
- **Names are tags.** Type `@` or tap a face, and the name goes in. A name typed without the `@` becomes a tag too, and so does every name the bot writes, so they all look the same. Names of one or two letters need the `@`, because they're often words as well.
- **Not yourself:** your own answer is marked, and you can't vote for it.
- **Secret until the reveal:** the view never says which answer is the bot's, who wrote what, or whether the model has answered.

## Edge cases

| Case | What happens |
| --- | --- |
| Nobody wrote a question | The bot starts |
| Fewer than 3 people answered | The round doesn't count, and the next question starts |
| The bot's answer equals a player's | Its spare answer is used |
| Two players wrote the same | Both are shown |
| The model fails or is late | A prepared question and answer are used |
| Someone leaves mid-round | Their answer stays, and the phase no longer waits for them |
