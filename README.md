# Urcade

**Your arcade.** Party games you host yourself and play from your phones: scan a QR code, type your name, play. No accounts and no app to install.

> **Status:** early, but playable. Both games work from start to end. See the [roadmap](docs/roadmap.md).

## Games

| Game | Players | In one line |
| --- | --- | --- |
| [Who's the Bot](games/whobot/RULES.md) | 4–20 | Everyone answers the same question, and so does an AI. Find its answer |
| [Mafia](games/mafia/RULES.md) | 6–20 | The server is the narrator, so everybody plays |

Every game is playable in Bulgarian and English.

## Run it

You need Docker.

```bash
docker compose up --build                    # on this computer: http://localhost:8080
docker compose --profile share up --build    # with a public address for phones anywhere
```

The log shows a link that makes your browser the server's admin. From there you open a room, and everyone scans the QR code. More in [docs/hosting.md](docs/hosting.md).

## How it works

One program holds the rooms and serves the pages. A game is one folder with its rules and its screens. An AI model of your choice writes questions, answers and stories; it never decides rules, points or roles, and every game works without it.

## Docs

| File | What's in it |
| --- | --- |
| [docs/hosting.md](docs/hosting.md) | Running an evening, and what to do when something goes wrong |
| [docs/roadmap.md](docs/roadmap.md) | Versions, the rehearsal, risks |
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
