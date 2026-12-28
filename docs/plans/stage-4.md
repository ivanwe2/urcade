# Stage 4: statistics and the study

**Goal:** rankings between evenings, and an answer to the four [hypotheses](../study.md#hypotheses).

**Read first:** [study](../study.md), [security](../security.md)

## `profiles` (Claude)

**Files:** `internal/platform/`. **Needs:** `store`, `http`

This was planned for ork, but the code for a new phone is security code.

- [ ] A one-time code moves a profile to a new phone. It's valid for 10 minutes, works once and wrong tries are limited
- [ ] Deleting a profile removes the device, the pseudonym and its votes

**Done when:** `go test ./internal/platform/...` passes, and Ivan has read the change.

## `stats` (ork)

**Files:** `internal/study/stats.go`. **Needs:** `study-log`

- [ ] Rankings and personal statistics, only from people who agreed
- [ ] A ranking by share found needs at least 20 votes

**Done when:** `go test ./internal/study` passes.

## `analysis` (Claude)

**Files:** `internal/study/analysis.go`, `cmd/analyse/`. **Needs:** `study-log`

- [ ] Found minus chance, with chance per vote, and 95% intervals from resampling whole rounds
- [ ] One result per hypothesis, "we can't tell" included
- [ ] On made-up data with a known answer, the interval covers it in about 95% of 1,000 runs

**Done when:** `go test ./internal/study` passes.

## `export` (ork)

**Files:** `internal/study/export.go`, `cmd/export/`. **Needs:** `analysis`

- [ ] CSV with votes and rounds, with new pseudonyms for every export
- [ ] A test plants a name, an answer and a device key, and finds none of them in the files
- [ ] An answer's text only with its author's permission

**Done when:** the tests pass, and the group has looked at the files before anything is published.
