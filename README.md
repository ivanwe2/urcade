# Urcade

**Your arcade.** Party games you host yourself and play from your phones: scan a QR code, type your name, play. No accounts and no app to install.

![Four phones: joining by QR code, Who's the Bot, Mafia and Team Quiz](docs/images/cover.jpg)

> **Status:** early, but playable. A few people and some bots have played the first two games. The quiz is new, and so far only bots have. See the [roadmap](docs/roadmap.md).

## Games

| Game | Players | In one line |
| --- | --- | --- |
| [Who's the Bot](games/whobot/RULES.md) | 4–20 | Everyone answers the same question, and so does an AI. Find its answer |
| [Mafia](games/mafia/RULES.md) | 6–20 | The server is the narrator, so everybody plays |
| [Two Truths and a Lie](games/truths/RULES.md) | 3–20 | Everybody lies once. Find out where. Needs no AI |
| [Team Quiz](games/quiz/RULES.md) | 4–24 | Everyone answers on their own phone, the team decides. Runs by itself |

Every game is playable in Bulgarian and English. The quiz's questions are in Bulgarian for now.

## Run it

On macOS or Linux:

```bash
curl -fsSL https://github.com/ivanwe2/urcade/releases/latest/download/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://github.com/ivanwe2/urcade/releases/latest/download/install.ps1 | iex
```

Your server's page opens in the browser. Open a room there, and everyone scans the QR code. Nothing to set up, and phones can join from anywhere. Prefer to download it yourself? The files are on the [release page](https://github.com/ivanwe2/urcade/releases/latest).

### With Docker

For a server that's always on. You need one file.

```bash
mkdir urcade && cd urcade
curl -fLO https://github.com/ivanwe2/urcade/releases/latest/download/compose.yaml

docker compose up                    # on this computer: http://localhost:8080
docker compose --profile share up    # with a public address for phones anywhere
docker compose --profile funnel up   # with an address that stays the same, through Tailscale
```

The log shows the link to your server's page. More in [docs/hosting.md](docs/hosting.md).

## Make a game

```bash
./dev bun install
./dev bun run new-game liars    # a small game that works at once
./dev bun run try liars         # play it with bots
```

Then follow [docs/making-a-game.md](docs/making-a-game.md). It's written for people and for AI agents, so you can also hand it to yours: "Read docs/making-a-game.md and make a game about…"

## Bring your own AI

Any agent that speaks [MCP](https://modelcontextprotocol.io) can take a seat and play. The host taps **Seat an AI** in the menu and gets an address for it. It sees only what a player in its seat sees.

## How it works

One program holds the rooms and serves the pages. A game is one folder with its rules and its screens. An AI model of your choice writes questions, answers and stories; it never decides rules, points or roles, and every game works without it.

## Docs

| File | What's in it |
| --- | --- |
| [docs/making-a-game.md](docs/making-a-game.md) | **Start here to add a game** |
| [docs/hosting.md](docs/hosting.md) | Running an evening, and what to do when something goes wrong |
| [docs/testing-with-phones.md](docs/testing-with-phones.md) | A test round before the first real evening |
| [docs/roadmap.md](docs/roadmap.md) | Versions, what has to work before an evening, risks |
| [docs/architecture.md](docs/architecture.md) | Parts, roles, the game contract, messages |
| [docs/security.md](docs/security.md) | Sessions and what we defend against |
| [docs/model.md](docs/model.md) | The AI model: what it does and what happens without it |
| [docs/design.md](docs/design.md) | Look, motion, sound |
| [docs/testing.md](docs/testing.md) | The checks every game passes |
| [docs/workflow.md](docs/workflow.md) | How we build: Claude Code and ork |
| [docs/plans/](docs/plans) | The current version, as tasks to tick off |
| [docs/decisions/](docs/decisions) | What we decided, and why |
| [docs/journal.md](docs/journal.md) | What happened along the way |
| [docs/study.md](docs/study.md) | Later: can people spot the AI? |

## License

[MIT](LICENSE)
