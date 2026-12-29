# How we build

- **Claude Code** makes the decisions a command can't check: the contract, the engine, sessions, screens.
- **[ork](https://github.com/ivanwe2/orkestr8R)** runs the orders that have a test to prove them, on the local model or a cheap cloud one. It picks the cheapest that's free.
- **A person** reads the security code and the Bulgarian texts, and plays.

## A task

1. A branch. The failing test first.
2. Small, checkable pieces go to ork as orders with a goal, files and a check. Someone reads each change before it's applied.
3. A pull request. It's merged when CI is green. The ones about security wait for a person.
4. A line in the [journal](journal.md). A [decision](decisions) gets its own file.

## Setting up ork

Jobs run in a container that has Bun, and `git`, which ork's search needs:

```bash
docker build -t urcade-ork:1.5 -f Dockerfile.ork .
ork doctor --try
```

Setup commands have to be in `allow_commands` as well. `ork doctor` says "exited -1" when they aren't.

Give a job one file or one function with its test, not a feature. The bots for the network were too much for a small model: seven of its 22 replies were cut off while it was still thinking, and it wrote nothing.

## Rules

- **Security code isn't delegated.** Neither are the contract and the engine.
- **"Passed" only means the checks pass.** Someone reads the change before `apply`.
- **Two failures and it's Claude's.** An order that fails twice gets finished by hand.
- **`ork.json` in this repo is public.** A server's address belongs in your user config.

### The GPU is shared

ork and the games use the same model. Free it before the rehearsal and the evening:

```bash
ork drain SERVER --now   # jobs move to another model, nothing new starts here
ork drain SERVER --off   # give it back to ork
```
