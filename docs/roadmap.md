# Roadmap

| Stage | Result | Plan | Status |
| --- | --- | --- | --- |
| 0 | The contract, its tests, an empty server on a public address | [stage-0](plans/stage-0.md) | Next |
| 1 | Rooms: join by QR, lobby, reconnect, bots | [stage-1](plans/stage-1.md) | |
| 2 | Who's the Bot, playable from start to end | [stage-2](plans/stage-2.md) | |
| 3 | Mafia | [stage-3](plans/stage-3.md) | |
| 4 | Profiles, statistics, the study's analysis and export | [stage-4](plans/stage-4.md) | |
| 5 | PixiJS scene, narrator's voice, more sounds and roles | Written after the first real game of Mafia | |

## First evening: New Year

Stages 0 to 2 make the game for New Year's Eve. These are goals, not promises. The decision is made at the rehearsal, not on the evening of the 31st.

| When | Goal |
| --- | --- |
| 29 December | Stages 0 and 1. Two phones and 10 bots sit in one lobby through the public address |
| 30 December | Stage 2 without decoration, then the rehearsal. Yes or no by 22:00 |
| 31 December | Fixes until noon, then nobody touches it |

If time runs short, cut in this order: shared screen, tricky mode, animations. Reconnect and the tests don't get cut.

### The rehearsal passes if

- [ ] 3 real phones, at least one iPhone and one Android, and 12 bots play 3 games in a row without a restart
- [ ] A phone locked for 60 seconds comes back to the same place
- [ ] The server is killed mid-round and the game goes on within 10 seconds
- [ ] With the model off, the round finishes with a prepared answer
- [ ] In 20 test rounds, the tester finds the bot in no more than 10
- [ ] Someone who has never seen the game joins and answers without help

If it doesn't pass, we play something else that evening and Who's the Bot waits for the next one.

**Not in the first version:** Mafia, statistics between evenings, voice, PixiJS, publishing data. Votes are recorded from the first game for people who agree.

## Risks

| Risk | What we do |
| --- | --- |
| The bot is obvious in Bulgarian | The blind test comes before the screens. If all three models fail, the first evening is in English |
| Not enough time before the 31st | Cut in the order above |
| Funnel or the internet goes down | [Home network mode](security.md#home-network-mode) |
| ork and the game want the GPU at the same time | [Free the model](workflow.md#the-gpu-is-shared) before the blind test, the rehearsal and the evening |
| The platform grows without need | A feature goes in only when two games want it |

## Open decisions

- [ ] Tone of the questions: family or 18+. Needed before stage 2's `questions`
- [ ] The second person for the blind test and the rehearsal
- [ ] Is the first evening on the server's own network, or somewhere else?
