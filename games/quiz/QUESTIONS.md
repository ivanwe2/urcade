# Questions

One file for each topic in [questions/](questions), and [numbers.ts](questions/numbers.ts) for the third stage. Adding one is adding an entry and a pull request. `bun test games/quiz/questions.test.ts` checks the format.

```ts
{ id: 'tech-32', level: 2, ask: 'Какво е гледала първата уебкамера?', right: 'Кана с кафе', wrong: ['Паркинг', 'Аквариум', 'Опашката в стола'], note: 'За да не става никой напразно.', wiki: 'en:Trojan Room coffee pot' },
```

- **`id`** never changes and is never used again, not even after a question is deleted. Servers remember which ones they've had.
- **`level`** is also what it's worth. 1: most people at the table know it, or can work it out. 2: somebody in each team might. 3: a good guess is as good as knowing.
- **`note`** comes with the answer. The best ones are what people repeat to somebody else the next day.
- **`wiki`** is where it says so, for whoever wants to argue.

## What makes a good one

- **Nobody has heard it before.** No largest planet, no capital of Australia, no "how many hearts does an octopus have". If an AI comes up with it at once, so did every other quiz.
- **You can talk about it.** "I don't know, but it can't be that one" is the game. A date nobody can work out is a dead question. Dates and amounts belong to the numbers, where close is good.
- **Wrong answers that somebody would defend.** One may be a joke, not three. The right one mustn't be the longest.
- **One right answer, also in five years.** No records that fall, no "currently", no "the newest".
- **For everybody.** Each topic needs questions for people who know nothing about it. Nobody should have to sit out the art round, or the technology one.
- **Plain Bulgarian**, up to 120 characters, answers up to 40. Nobody's gender has to be known.
- Nobody's disaster as a joke if somebody at the table might have been there.

## How these were checked

By Claude, on 1 January 2027, and not yet by people at a table.

1. Two AI models wrote down the questions they'd put into a quiz, typical ones and surprising ones. Ours that matched were replaced.
2. Two models answered ours without seeing the solution.
3. Each one was compared with its page in Wikipedia.

If one is wrong anyway, open an issue with its first words.
