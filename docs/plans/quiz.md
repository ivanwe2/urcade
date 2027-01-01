# Team Quiz

**Goal:** a quiz in teams where everyone answers on their own phone, and which runs by itself. Ivan's idea from New Year's Eve: "the main pain point is one phone per team".

**Rules:** [games/quiz/RULES.md](../../games/quiz/RULES.md). **Decided with Ivan:** majority decides, Bulgarian questions first, none of the worn-out ones, for students in their twenties, mostly engineers, but fair to everyone else.

| # | What | Files | Done when |
| --- | --- | --- | --- |
| 1 | Questions stay used after the room is gone | `packages/sdk`, `packages/engine`, `apps/hub`, Who's the Bot | Two rooms after each other get different questions |
| 2 | The rules | `games/quiz/game.ts`, `team.ts`, `game.test.ts` | `check:games quiz --games 1000` finds nothing, and every rule in RULES.md that can be argued about has a test |
| 3 | The screens | `games/quiz/Phone.tsx`, `text.ts` | `shots quiz` finds nothing at 320 px, and somebody has looked |
| 4 | The questions | `games/quiz/questions/*.ts`, `QUESTIONS.md`, `questions.test.ts` | At least 24 in each of 10 topics and 40 numbers, checked as below |
| 5 | A whole game in real browsers and with bots over the network | | Nothing in the log |

## How the questions are checked

1. **Not worn out:** two models write down 500 typical quiz questions. Ours that match one are replaced.
2. **Right:** two models answer ours without seeing the solution. Where one disagrees, a person or Claude looks at the source, and the question is changed or dropped.
3. **One right answer only,** and it mustn't stop being right: no records that fall, no "currently".
4. **Bulgarian:** Ivan reads some of each topic.

## Later

English questions, rounds with pictures and music, questions of your own.
