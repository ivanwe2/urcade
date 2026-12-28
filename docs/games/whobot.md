# Who's the Bot

Package: `whobot`. 4 to 20 players, 8 rounds.

Everyone answers the same question, and so does the model. Then you look for its answer.

## A round

1. **Question, 60 seconds.** Everyone writes up to 80 characters. The model gets the question at the same moment and its answer waits, hidden.
2. **Vote, 45 seconds.** At most 7 answers appear, shuffled: up to 6 human ones and exactly 1 from the bot. Everyone marks the bot, how sure they are (1 to 5) and their favourite answer.
3. **Reveal.** The answers turn over one by one, the bot's last. You see who voted for what.
4. **Points.** The ranking, then the next round.

A phase ends early when everyone's ready.

## Points

| | Fair mode (default) | Tricky mode |
| --- | --- | --- |
| You found the bot | +2 | +2 |
| Someone's favourite is your answer | +1 per vote | +1 per vote |
| Someone thought you were the bot | 0 | +1 per vote |
| Counts for the study | Yes | No |

Tricky mode is funnier, but it makes people write like a machine and spoils the data. That's why it's separate.

## Rules that keep it fair

- **More than 6 players:** authors take turns, so everyone is shown about equally often. Everyone always votes.
- **No small giveaways:** every answer loses its final full stop and its first letter becomes lower case. The original is kept.
- **Not yourself:** your own answer is marked, and you can't vote for it as the bot or as your favourite.
- **Secret until the reveal:** the view never says which answer is the bot's, or who wrote what.

## Edge cases

| Case | What happens |
| --- | --- |
| Fewer than 3 people answered | The round doesn't count, and the next question starts |
| The bot's answer equals a player's | A prepared answer is used instead |
| Two players wrote the same | Both are shown |
| The model fails or is late | A prepared answer is used, and the round is marked |
| Someone leaves mid-round | Their answer stays, and the phase no longer waits for them |

## Questions

60 to start with, in both languages, 15 of each kind: opinion, imagination, habits, and "only our group". No factual ones: the model gives itself away at once.
