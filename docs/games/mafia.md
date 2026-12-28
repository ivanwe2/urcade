# Mafia

Package: `mafia`. 6 to 20 players.

The server is the narrator, so everybody plays. Version one has 4 roles: wolf, seer, doctor and villager.

## A game

1. **Roles.** The card shows only while your finger is on it.
2. **Night, 40 seconds.** Everyone taps: wolves pick a victim, the seer checks someone, the doctor protects someone, villagers mark who they suspect. So neither sound nor light gives anyone away. Nobody dies on the first night.
3. **Morning.** The narrator says what happened.
4. **Day, 4 minutes.** You talk in person, then vote in secret and at the same time. A tie sends nobody out.
5. **End.** The village wins when no wolves are left. The wolves win when they're at least half of the living. The whole story is shown, with who suspected whom.

The dead keep talking and have one last vote, to use once. The doctor can't protect the same person two nights in a row.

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

The numbers get adjusted after real games.
