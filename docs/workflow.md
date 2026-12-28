# How we build

- **Claude Code** makes the decisions a command can't check: the contract, rooms, sessions, screens.
- **[ork](https://github.com/ivanwe2/orkestr8R)** runs the orders that have a test to prove them, on the local model or a model with a key.
- **A person** approves the contract, reads the changes and plays.

In [ork's own measurements](https://github.com/ivanwe2/orkestr8R/blob/main/docs/dogfood/v1.0.md) the local Qwen3.8 27B managed both small orders and one of the two large ones. So small orders go to it and large ones to a model with a key, or to Claude.

## 1. Stage 0, without ork

ork's setup runs the project's tests, and an empty repo has none. Start Claude Code in the repo and give it this:

```text
Read docs/roadmap.md, docs/architecture.md and docs/plans/stage-0.md.
Do stage 0 task by task, without ork. Tick each task off in the plan as it's done.
Show me the contract first and wait for my OK. Don't push until I say so.
```

## 2. Turn ork on

Once stage 0 is in `main`, from the repo root. It needs ork 0.9.8 or newer: earlier versions couldn't write Go's build cache in the sandbox.

```bash
ork update
ork init
ork init --allow "npm --prefix web test" --allow "npm --prefix web run typecheck"
ork doctor --try
```

- **Where the models run:** your server's address, ending in `/v1`, and its key.
- **Model:** the one you already use with ork. Run `ork init` once more to add a second one with an API key, for large orders.
- **Sandbox:** yes. **Agents:** Claude Code.
- **Why `--allow`:** without it ork refuses the checks for `web/`.

`ork doctor --try` has to be all green. Then look at `ork.json` before you commit it: this repo is public, so a home server's address belongs in your user config, not in the file here. Open a new Claude Code session afterwards, so it sees ork's tools.

## 3. The first orders

[`plans/stage-1.toml`](plans/stage-1.toml) has three orders that don't depend on each other: `store`, `llm` and `whobot-rules`.

```bash
ork plan check docs/plans/stage-1.toml
ork plan run docs/plans/stage-1.toml --detach
ork serve --phone
```

That's at most $0.90 for the three, not counting an order that fails and moves to a stronger model (`escalate`). Meanwhile Claude writes `lobby` and starts `room`.

## 4. Every stage after that

Tell Claude Code "do stage 2 with ork". It goes through this:

1. Write what's decided to `notes.md`: the parts, who writes what, what it may cost.
2. `ork plan draft --from notes.md --run`. A model writes the plan, a second one checks it, and the orders start.
3. `ork plan wait ID`. Comes back when it's done or has a question.
4. `ork diff ID --part 1`, then the next parts. Claude reads the changes, you look at what matters.
5. `ork plan fix ID 1 3` if findings 1 and 3 should be fixed.
6. `ork plan apply ID`. Lands on your branch.

## Rules

- **Security code isn't delegated.** Sessions, codes, cookies and limits are Claude's, and a person reads them.
- **"Passed" only means the checks pass.** Someone reads the change before `apply`.
- **Two failures and it's Claude's.** An order that fails twice gets finished by hand; the stage doesn't wait for it.

### The GPU is shared

ork and the games use the same model. Free it before the blind test, the rehearsal and the evening:

```bash
ork drain SERVER --now   # jobs move to another model, nothing new starts here
ork drain SERVER --off   # give it back to ork
```
