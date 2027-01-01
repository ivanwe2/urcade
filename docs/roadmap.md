# Roadmap

| Version | What someone can do | Main pieces |
| --- | --- | --- |
| **0.1 First playable** | Friends scan a QR and play both games | Done. [Plan](plans/v0.1.md) |
| **0.2 A better evening** | The AI host talks, latecomers get in, your own AI takes a seat, and one guide shows how to add a game | Built, tried with bots only. [Plan](plans/v0.2.md) |
| **0.3 Anyone can run it** | One download or one Docker command | Files for Windows, macOS and Linux, published image, AI model set up in the browser, wishes for the next game. [Draft plan](plans/v0.3.md) |
| **Between 0.3 and 0.4: Team Quiz** | A quiz in teams where everyone answers on their own phone, and it runs by itself | [Plan](plans/quiz.md), questions in Bulgarian |
| **0.4 Games by other people** | Add somebody else's game from the admin page, without trusting it | Games as add-ons, sandbox for rules and screens, a shared list. [The idea](#sharing-games) |
| **0.5 No server** | Open a web page, be the host | Engine in the browser, WebRTC |
| **1.0** | Games keep working after updates | Contract frozen, versioned |
| Later | | A second engine mode for action games, Bluetooth in a native app, voice, drawn characters, [the study](study.md) |

## First evening: New Year

The decision is made at the rehearsal on 30 December, by 22:00, for each game separately. Nothing changes after noon on the 31st.

If time runs short, cut in this order: animations, awards, tricky mode, English backup questions, Mafia. Reconnecting, handing over a seat, leak checks and no-go topics don't get cut.

### The rehearsal passes if

- [ ] 3 real phones, at least one iPhone and one Android, and 12 bots play 3 games in a row without a restart
- [ ] A phone locked for 60 seconds comes back to the same place
- [ ] The server is killed mid-round and the game goes on within 10 seconds, with the same time left
- [ ] With the model off, Who's the Bot finishes with prepared questions and answers
- [ ] In 20 test rounds, the tester finds the bot in no more than 10
- [ ] Nobody can tell a role by looking at someone else's phone from 2 metres
- [ ] Someone who has never seen the games joins and plays without help

## Sharing games

An idea for 0.4, not a plan yet. Today a game is a folder that is built into Urcade. As an add-on it would be loaded while Urcade runs, and people could share it.

- **Most of it is there.** The hub is handed its games and knows none by name. Rules and screens exchange plain JSON, and phones load each game's screen on its own. Only `games/index.ts` and `games/screens.ts` tie them to the build.
- **The sandbox comes first.** Adding a stranger's game means running a stranger's code, on the computer and on every phone in the room.
- **The marketplace is a list in a public repo:** for each game an address, a version and a checksum. Adding one is a pull request, and GitHub plays it with `check:games` before anyone looks at it. The admin page shows the list with an **Add** button. No server of ours, no accounts, no payments.
- **Our own games go the same way,** or the add-ons would always be second class.

Until then a game is shared through a pull request to this repo, see [making a game](making-a-game.md).

## Risks

| Risk | What we do |
| --- | --- |
| The bot is obvious in Bulgarian | Tried at the rehearsal with each model. If none passes, play Mafia |
| Not enough time before the 31st | Cut in the order above |
| The public address goes down | Home Wi-Fi. The host hands seats back with a code |
| ork and the game want the GPU at the same time | [Free the model](workflow.md#the-gpu-is-shared) before the rehearsal and the evening |
| The engine grows without need | A feature goes in only when two games want it |
