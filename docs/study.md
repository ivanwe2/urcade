# The study: can people spot the AI?

> **Later.** Version 0.1 records nothing, so there is no consent screen. This is the plan for when the study comes back.

We measure whether the people in one group of friends find the bot's answer more often than chance. In [Human or Not](https://arxiv.org/abs/2305.20010) players guessed right in 68% of the games, and in 60% when they were facing a bot. That was a choice between two options and ours is between six or seven, so the percentages can't be compared directly.

## Hypotheses

Written down before the first game.

1. We find the bot more often than chance.
2. We get better with every round.
3. The bot is easier to spot in Bulgarian than in English.
4. The "only our group" questions give it away most.

## What's recorded

| Per round | Per vote |
| --- | --- |
| Question, kind and language | The voter's pseudonym |
| Model, prompt version, settings | Found the bot or not |
| Number of answers shown | How many answers they chose from |
| Live answer or a prepared one | Confidence from 1 to 5 |
| Mode: fair or tricky | Time to vote, and the round's number |

Rounds with a prepared answer and the tricky mode stay out of the analysis.

## What we can claim

The main number is **found minus chance**. Chance is worked out per vote: 1 divided by the answers that person could choose. With seven shown that's 1 in 6 when their own is among them, and 1 in 7 otherwise.

| Votes | If 30% found it, the truth is between |
| --- | --- |
| 80 (one evening) | 21 and 41% |
| 150 | 23 and 38% |
| 300 | 25 and 35% |

These are 95% Wilson intervals. Votes in one round influence each other, so the real limits are wider and the analysis resamples whole rounds. The result is about this group, not about people in general.

## Consent and publishing

- **On joining:** one screen with a clear choice, "Record me" or "Play without recording". The game is the same either way.
- **Published:** votes and totals, with pseudonyms. An answer's text only if its author allowed it.
- **Texts** stay on the server and are deleted after 90 days unless allowed.
- **The room's action log** holds everyone's answers, because a restart needs it. It's deleted when the game ends and is never used for the study.
- **Deleting:** a button in the profile removes the pseudonym and its votes, until the day of publishing.
- **Before publishing,** the group looks at the data together. Among 8 people a pseudonym is easy to guess.

Once personal data is on the open internet, the GDPR exception for personal and household activity [no longer applies](https://www.thomashelbing.com/en/wissen/dsgvo-hub/rechtsprechung/1.4.43-eugh-lindqvist). That's why the consent is needed. This isn't legal advice.
