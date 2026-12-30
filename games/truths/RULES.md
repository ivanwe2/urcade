# Two Truths and a Lie

3 to 20 players. Everyone writes two truths and a lie about themselves. Then the others look for the lie, one person at a time. About 8 minutes, and it needs no AI.

## Phases

| Phase | Time | What happens |
| --- | --- | --- |
| `write` | 120 s | Everyone writes two true statements and one lie, each up to 90 characters. Doing nothing is fine |
| `guess` | 40 s, at least 20 | One person's three statements, mixed. Everyone else picks the one they think is the lie, and may change their mind. The author defends themselves out loud, and the lie isn't marked on their screen, because the person next to them is looking |
| `reveal` | 12 s | Which one was the lie, who fell for what, and the scoreboard |

`guess` and `reveal` repeat for each author: at most 8, chosen at random.

## Points

- 2 for finding the lie
- 1 for the author for everyone who picked a true statement

**Awards:** `liar`, best liar: fooled the most people. `detective`: found the most lies. Shared by two at most, and nobody gets one with zero.

## Secret until the reveal

Which statement is the lie, for everyone but the author. And who picked what.

## Edge cases

| Case | What happens |
| --- | --- |
| Nobody wrote anything | The game ends |
| The author has left | Their round is played anyway |
| Somebody comes late | They get in when the next `guess` begins, and can only guess |
| Two statements are the same | Refused with `same-twice` |
| One is empty | Refused with `empty` |
| The author picks | Refused, because only the others may move |
