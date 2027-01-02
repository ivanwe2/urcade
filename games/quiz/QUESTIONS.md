# Questions

One file for each topic in [questions/](questions), [pictures.ts](questions/pictures.ts) for the close-ups and [numbers.ts](questions/numbers.ts) for the numbers. Adding one is adding an entry and a pull request. `bun test games/quiz/questions.test.ts` checks the format.

```ts
{ id: 'tech-32', level: 2, ask: 'Какво е гледала първата уебкамера?', right: 'Кана с кафе', wrong: ['Паркинг', 'Аквариум', 'Опашката в стола'], note: 'За да не става никой напразно.', wiki: 'en:Trojan Room coffee pot' },
```

- **`id`** never changes and is never used again, not even after a question is deleted. Servers remember which ones they've had.
- **`level`** is also what it's worth. 1: most people at the table know it, or can work it out. 2: somebody in each team might. 3: a good guess is as good as knowing.
- **`note`** comes with the answer. The best ones are what people repeat to somebody else the next day.
- **`wiki`** is where it says so, or the page about it, for whoever wants to argue.

## What makes a good one

- **Nobody has heard it before.** No largest planet, no capital of Australia, no "how many hearts does an octopus have". If an AI comes up with it at once, so did every other quiz.
- **You can talk about it.** "I don't know, but it can't be that one" is the game. A date nobody can work out is a dead question. Dates and amounts belong to the numbers, where close is good.
- **Wrong answers that somebody would defend.** One may be a joke, not three. The right one mustn't be the longest.
- **One right answer, also in five years.** No records that fall, no "currently", no "the newest".
- **For everybody.** Each topic needs questions for people who know nothing about it. Nobody should have to sit out the art round, or the technology one.
- **Plain Bulgarian**, up to 120 characters, answers up to 40. Nobody's gender has to be known.
- Nobody's disaster as a joke if somebody at the table might have been there.

## How these were checked

By Claude, on 1 January 2027. Nobody has played them yet.

1. **Worn out?** Two AI models wrote down about 900 quiz questions, 500 typical ones and 400 "surprising" ones. None of ours was among the typical ones. 15 were among the surprising ones and were replaced.
2. **Answerable?** Two models answered ours without seeing the solution. The better one agreed with all but two: the name of a song, and a contest Bulgaria won after the model was trained.
3. **True?** A model looked for the sentence that proves each answer on its page in Wikipedia, and a script checked that the sentence is really there. 306 of 352 answers were proven that way. Six were wrong or disputed and were changed, and so were about 30 notes. The other 40 are about things their page doesn't mention, such as the animal on a logo.
4. **Good Bulgarian?** Proofread by a model. A person who speaks it still has to read them.

If one is wrong anyway, open an issue with its first words.

## Close-ups

A question with two pictures in [pictures/](pictures): a piece of a photo, and the whole photo for the answer.

- **Only photos that anyone may use without asking or naming anybody:** CC0 or public domain. Where each one is from is in [SOURCES.md](pictures/SOURCES.md).
- **The name of a file says nothing.** Every phone can look through all of them, so a piece and its photo have two names that don't fit together.
- **Both are 4:3,** the piece 640 pixels wide and the whole 960, as WebP and under 110 KB. `at` says where the piece is, so the screen can move away from it.
- **The piece has to be fair.** Once you know it, you see it. If it could just as well be one of the wrong answers, it's a bad piece.
- **Wrong answers look like it too.** That's the whole fun: a kiwi or a tennis ball?
- **Know what's on the photo.** A title can be wrong or vague: one "zebra skin" was brown, so it isn't here.
- No people who could be recognised, no brands, nothing that turns somebody's stomach while they're eating.

The first 47 are from 2 January 2027. Claude picked and cut them and looked at every one, a model proofread the notes. Nobody has played them yet.
