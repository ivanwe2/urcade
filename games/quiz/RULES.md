# Team Quiz

4 to 24 players in 2 to 4 teams, about 15 minutes. **Everyone answers on their own phone, and the team's answer is what most of them chose.** Nobody reads the questions out and nobody runs it: the clock does.

## What it's about

In a normal pub quiz one person holds the phone and the others watch. Here everybody in the team votes, sees at once what the others voted, and has until the clock runs out to talk them out of it. Arguing is the game.

## Teams

- **2 to 4 teams:** 🦊 foxes, 🐻 bears, 🦉 owls, 🐺 wolves. By default there are 2 up to 7 people, 3 up to 11, and 4 from 12. The host can choose, but a team never has fewer than 2.
- Everyone picks a team, and a full one takes nobody else, so they stay equal. Whoever doesn't pick gets a place. Or the host lets Urcade shuffle everyone.
- **The captain** breaks ties. It's somebody else in every stage. If the captain is gone, the next one takes over.
- Whoever comes late joins the smallest team at the next stage.

## Phases

| Phase | Time | What happens |
| --- | --- | --- |
| `teams` | 30 s, at least 8 | Pick a team. After a shuffle: 10 s to find each other |
| `stage` | 8 s | What comes now, and who the captains are |
| `topic` | 20 s | Only before stage 2: everyone votes for one of 4 topics |
| `ask` | 35 s, harder ones 45 s, the last one 60 s | One question, 4 answers. You can change yours until the end |
| `guess` | 45 s | One question with a number for an answer |
| `bet` | 25 s | Only before the last question: how much does the team dare? |
| `reveal` | 11 s, the last one 15 s | The right answer, what each team said, and who knew better. After a close-up, the whole photo |

`ask` ends early when everyone in every team has answered and every team agrees. It takes at least 5 s.

## Stages

| | Normal | Short | |
| --- | --- | --- | --- |
| 1. Warm-up | 5 questions | 3 | Each from another topic, mostly easy |
| 2. Your topic | 6 | 3 | One topic, from easy to hard |
| 3. Close-up | 3 | 2 | A small piece of a photo. What is it? From easy to hard |
| 4. The number | 3 | 2 | The team closest to it wins |
| 5. All or nothing | 1 | 1 | Hard. The teams see its topic and bet before they see the question |

**How hard:** the host can make it lighter or harder. That moves every stage by about one level.

## The team's answer

- **The one most of them chose.** With a tie it's the captain's, if it's one of those. Otherwise it's drawn.
- Whoever doesn't answer doesn't count. A team where nobody answers has no answer.
- **A number:** the middle one of the team's guesses. With an even count it's halfway between the two in the middle, rounded. So one wild guess does no harm.

## Points for the team

- **A right answer:** 1, 2 or 3, by how hard it is. Being fast is worth nothing, because it would end the talking.
- **Closest number:** 3. With three or four teams the second gets 1. Equally close teams get the same.
- **The bet:** nothing, half or all of their points. A team with fewer than 3 may bet as if it had 3. Right, and they win the bet. Wrong, and they lose it, but nobody goes below zero. No votes means no bet.
- The most points win. Equal teams win together. For the evening it's 3 points for each winner, as in every team game.

**For yourself:** 1 for every right answer of your own, whatever the team said, and 1 for the closest guess of all. It decides nothing. It's on the last screen, for those who always knew better.

**Awards:** most right answers, most often right while the team was wrong, most often the closest guess. Shared by two at most.

## Who sees what

- **While the clock runs** only your own team sees your answer. Everyone sees who has answered.
- **Bets** are secret until the last question is on the screen.
- The right answer, the note, the whole photo and the other teams' answers come with the reveal. Until then a phone only knows the piece, under a name that says nothing.

## The AI host

It writes no questions and checks no answers, because it can be wrong and sure about it. Between the stages it says something about how it's going, by name. With the model off, written lines do that.

## The questions

See [QUESTIONS.md](QUESTIONS.md). They're in Bulgarian for now, also in an English room. Whatever has come up on a server comes back only when everything else has been used.

## Edge cases

| Situation | What happens |
| --- | --- |
| A whole team leaves | The others go on. Nobody waits for it |
| Somebody is away for a minute | Nobody waits for them any more. Their place in the team stays |
| Nobody knows it | Everyone sees the answer, nobody gets anything |
| The host pauses | Every phone covers the question and the clock stands still, so a pause is no time to think |
| The host skips | The phase ends as if the time were over |
| A topic runs out of questions | The one that came up longest ago |
| A photo doesn't load | The question and the answers are there all the same. The team can still argue |
| An AI at the table | It can't see photos, and is told to go with its team |
