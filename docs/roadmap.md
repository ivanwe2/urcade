# Roadmap

| Version | What someone can do | Main pieces |
| --- | --- | --- |
| **0.1 First playable** | Friends scan a QR and play both games | Done. [Plan](plans/v0.1.md) |
| **0.2 A better evening** | The AI host talks, latecomers get in, your own AI takes a seat, and one guide shows how to add a game | Built, tried with bots only. [Plan](plans/v0.2.md) |
| **0.3 Anyone can run it** | One download or one Docker command | Files for Windows, macOS and Linux, published image, AI model set up in the browser, wishes for the next game. [Draft plan](plans/v0.3.md) |
| **0.4 Games by other people** | Drop in somebody else's folder without trusting it | SDK package, sandbox for rules and screens |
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

## Risks

| Risk | What we do |
| --- | --- |
| The bot is obvious in Bulgarian | Tried at the rehearsal with each model. If none passes, play Mafia |
| Not enough time before the 31st | Cut in the order above |
| The public address goes down | Home Wi-Fi. The host hands seats back with a code |
| ork and the game want the GPU at the same time | [Free the model](workflow.md#the-gpu-is-shared) before the rehearsal and the evening |
| The engine grows without need | A feature goes in only when two games want it |
