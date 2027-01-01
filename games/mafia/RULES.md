# Mafia

> Reviewed after the first games with people, on 30 December 2026. The numbers get adjusted after more of them.

6 to 20 players. The server is the narrator, so everybody plays. Four roles: killer, detective, doctor and citizen. A game of 10 takes about 25 to 30 minutes.

## Phases

| Phase | Time | What happens |
| --- | --- | --- |
| `deal` | 20 s, at least 6 | Hold a finger on the card to see your role. Below it, for everyone: how many there are of each role, and what they do |
| `night` | 40 s, at least 20 | Everyone taps one person: killers a victim, the detective someone to check, the doctor someone to protect, citizens who they suspect |
| `morning` | 12 s | The narrator says what happened. Nobody dies on the first night |
| `talk` | 2, 4 or 6 min | In person. Ends early when more than half tap "ready to vote" |
| `vote` | 30 s | Secret, at the same time. "Nobody" is a choice. A tie sends nobody out |
| `verdict` | 12 s | Who voted for whom |
| `story` | 40 s | The whole story: roles, night choices, who suspected whom, and the narrator's version of it |

The town wins when no killers are left. The mafia wins when they're at least half of the living.

## The narrator

The bare fact is always on the screen at once, in written words. The AI adds how it happened, when it's ready, and nobody waits for it.

- **It can't give anything away, because it doesn't know anything.** Before the end it gets only the event, the names of those who are out, and their roles if the host shows them. Not the names of the living either, so it can't point at anyone by accident.
- At the end it gets everything and tells what the players didn't know.
- A story that comes too late is thrown away.

## Details

- **Roles of the dead:** the host picks before each game: shown at once (default) or only at the end.
- **Killers disagree:** they see each other's choice live and can change it. Most choices win, a tie is drawn at random, no choice means nobody dies.
- **The detective** gets the answer in the morning, in a note. Everyone gets one, and the night's screen says so. What they know so far is on their card, at night too.
- **All phones look the same at night.** The screen says "Choose"; your task shows only while you hold a finger on it. Everyone gets a short text afterwards, so the detective isn't the only one reading.
- **The dead** stay silent. A dead detective who may talk would end the game. They have one last vote, to use once, and they don't see the roles of the living.
- **Latecomers** watch until the next game: the cards are dealt.
- **The doctor** may protect themselves, but nobody two nights in a row. The first night doesn't count, because nobody can die. Their card says whom they protected last.
- **Someone who leaves** is out after two whole nights away in a row. A locked phone or a trip to the kitchen is no reason to die.
- **If nothing ever happens,** the mafia wins after twice as many nights as there are players.
- **Points,** only at the end, and only for those on the winning side who are still alive: 3 each, and 1 for the detective for each killer found. The dead and the losers get nothing, for the evening too.
- **Awards:** best liar, sharpest eye, first to go.

## How many killers

From a simulation of 200,000 games per size:

| Players | Killers | Town wins, random votes | Town wins, slightly better votes |
| --- | --- | --- | --- |
| 6–9 | 2 | 49–57% | 57–75% |
| 10–14 | 3 | 39–47% | 56–71% |
| 15–18 | 4 | 33–39% | 58–67% |
| 19–20 | 5 | 27–30% | 54–58% |

"Slightly better" means that on 20% of the days the town hits a killer on purpose.

What the simulated players do, so the balance test can repeat it:

- No death on the first night, but the detective checks someone.
- The detective checks a random living person they haven't checked. When they know a living killer, they say so the next day and that killer goes out.
- From then on the killers go for the detective, and the doctor protects them every other night. Otherwise both choose at random, the killers never one of their own.
- Without a known killer the day's vote is random, but after the detective has spoken it spares them and the people they cleared.
- Ties and the dead's last vote aren't in it.

`balance.test.ts` plays these games and keeps every size within 3 points of its row. The numbers get adjusted after real games.
