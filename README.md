# Urcade

**Your arcade.** Party games you host at home and play from your phones: scan a QR code, pick a character, play. No accounts and no app to install. The server runs only while you play.

> **Status:** planning. Nothing runs yet. See the [roadmap](docs/roadmap.md).

## Games

| Game | Players | In one line | Status |
| --- | --- | --- | --- |
| [Who's the Bot](docs/games/whobot.md) | 4–20 | Everyone answers the same question, and so does a local model. Find its answer | Planned, first |
| [Mafia](docs/games/mafia.md) | 6–20 | The server is the narrator, so everybody plays | Planned, second |

## How it works

One Go binary serves the pages, holds the rooms and keeps a SQLite file. It gets a public HTTPS address through Tailscale Funnel, so there's no domain to buy and no port to open. A local model writes answers and stories; it never decides rules, points or roles. A game is one Go package and one React folder.

Every game is playable in Bulgarian and English.

## Docs

| File | What's in it |
| --- | --- |
| [docs/roadmap.md](docs/roadmap.md) | Stages, dates, the rehearsal, open decisions |
| [docs/architecture.md](docs/architecture.md) | Decisions, the game contract, folders, protocol |
| [docs/security.md](docs/security.md) | Sessions and what we defend against |
| [docs/model.md](docs/model.md) | The local model: choice, prompts, fallback |
| [docs/design.md](docs/design.md) | Look, motion, sound |
| [docs/testing.md](docs/testing.md) | The checks every game passes |
| [docs/study.md](docs/study.md) | The study: can people spot the AI? |
| [docs/workflow.md](docs/workflow.md) | How we build: Claude Code and ork |
| [docs/plans/](docs/plans) | One file per stage, as tasks to tick off |

## License

MIT. The `LICENSE` file lands with stage 0.
