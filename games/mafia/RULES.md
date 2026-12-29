# Mafia

> **Draft.** Playable as written; to be discussed in depth before the rehearsal.

6 to 20 players. The server is the narrator, so everybody plays. Four roles: wolf, seer, doctor and villager. A game of 10 takes about 25 to 30 minutes.

## Phases

| Phase | Time | What happens |
| --- | --- | --- |
| `deal` | 20 s, at least 6 | Hold a finger on the card to see your role |
| `night` | 40 s, at least 20 | Everyone taps one person: wolves a victim, the seer someone to check, the doctor someone to protect, villagers who they suspect |
| `morning` | 12 s | The narrator says what happened. Nobody dies on the first night |
| `talk` | 2, 4 or 6 min | In person. Ends early when more than half tap "ready to vote" |
| `vote` | 30 s | Secret, at the same time. "Nobody" is a choice. A tie sends nobody out |
| `verdict` | 12 s | Who voted for whom |
| `story` | 40 s | The whole story: roles, night choices, who suspected whom, and the narrator's version of it |

The village wins when no wolves are left. The wolves win when they're at least half of the living.

## The narrator

The bare fact is always on the screen at once, in written words. The AI adds how it happened, when it's ready, and nobody waits for it.

- **It can't give anything away, because it doesn't know anything.** Before the end it gets only the event, the names of those who are out, and their roles if the host shows them. Not the names of the living either, so it can't point at anyone by accident.
- At the end it gets everything and tells what the players didn't know.
- A story that comes too late is thrown away.

## Details

- **Roles of the dead:** the host picks before each game: shown at once (default) or only at the end.
- **Wolves disagree:** they see each other's choice live and can change it. Most choices win, a tie is drawn at random, no choice means nobody dies.
- **All phones look the same at night.** The screen says "Choose"; your task shows only while you hold a finger on it. Everyone gets a short text afterwards, so the seer isn't the only one reading.
- **The dead** keep talking and have one last vote, to use once. They don't see the roles of the living.
- **Latecomers** watch until the next game: the cards are dealt.
- **The doctor** may protect themselves, but nobody two nights in a row. The first night doesn't count, because nobody can die.
- **Someone who leaves** and is still away after a whole night is out. A phone that was locked for a while is no reason to die.
- **If nothing ever happens,** the wolves win after twice as many nights as there are players.
- **Points,** only at the end: winners 3, still alive 1, the seer 1 for each wolf found.
- **Awards:** best liar, sharpest eye, first to go.

## How many wolves

From a simulation of 200,000 games per size:

| Players | Wolves | Village wins, random votes | Village wins, slightly better votes |
| --- | --- | --- | --- |
| 6–9 | 2 | 49–57% | 57–75% |
| 10–14 | 3 | 39–47% | 56–71% |
| 15–18 | 4 | 33–39% | 58–67% |
| 19–20 | 5 | 27–30% | 54–58% |

"Slightly better" means that on 20% of the days the village hits a wolf on purpose.

What the simulated players do, so the balance test can repeat it:

- No death on the first night, but the seer checks someone.
- The seer checks a random living person they haven't checked. When they know a living wolf, they say so the next day and that wolf goes out.
- From then on the wolves go for the seer, and the doctor protects them every other night. Otherwise both choose at random, the wolves never one of their own.
- Without a known wolf the day's vote is random, but after the seer has spoken it spares them and the people they cleared.
- Ties and the dead's last vote aren't in it.

`balance.test.ts` plays these games and keeps every size within 3 points of its row. The numbers get adjusted after real games.
