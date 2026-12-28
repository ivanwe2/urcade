@AGENTS.md

<!-- orkestr8r:begin -->
## Delegating with orkestr8R

- In a new session, run `ork status` first: everything that's open, each with its next command.
- Delegate mechanical, checkable work (tests for existing code, boilerplate, refactors that follow
  a pattern, docs) to a cheaper model: `ork_delegate`, then `ork_wait` (again while
  `data.timed_out`), read the report, then `ork_apply` or `ork_discard`. Without the tools, the
  `ork` CLI does the same (`ork run --detach`, `ork wait`, `ork apply`).
- One goal and at least one check per order. Name the files, functions and tests, and run each
  check yourself first.
- Leave the role out to let ork pick the cheapest model that is free (the local one when it's
  idle), or name one; `ork route` shows where an order would go.
- Ask where something is (`ork_ask` with no paths): you get the exact lines. Read what comes back instead of whole files.
- Several orders that land together, or one that needs another: one plan (`ork_plan`), merged
  into one branch with checks after each merge. A `waiting` job asked you: `ork_answer` it.
- Start a plan from decisions: write the pieces with what you decided about each, then `ork plan draft --from notes.md` (`ork_plan_draft` with `from`); read the questions and the findings, edit the file or `--revise` it, and never run a draft unread.
- `ork guide` has the rest: when to delegate, the order, plans, reading the report.
<!-- orkestr8r:end -->
