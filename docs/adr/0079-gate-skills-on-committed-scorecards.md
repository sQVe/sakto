# ADR 0079: Gate each skill on a committed scorecard

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Live results lived in session scratchpads and PR descriptions. Some were lost, and nothing stopped a
skill from changing without a rerun. A model upgrade left no earlier result to compare against.

## Decision

After a live run is reviewed, commit a small scorecard to `verification/evals/results/<skill>/`. It
records the skill commit, hashes of the skill bundle and of its cases, the harness, CLI version,
model, effort and each trial's verdict and review. Keep traces, patches and reviews outside Git in
`~/.local/share/sakto/evidence/`. Never save a profile or login file there.

The repository check fails for a skill unless its newest scorecard matching the current bundle and
case hashes has a passing trial for every case. Changing the skill, any guidance it links or its
cases therefore requires a new live run before merge. Skills that shipped before this gate sit on a
shrinking list until their first scorecard lands. A new skill never joins that list.

## Consequences

Anyone can rerun a skill months later and compare with `pnpm run evals compare <skill>`. The check
stays offline because it compares hashes and never starts a model. A one-word edit to a shared
playbook can require reruns for every skill that links it. Reformatting a case file counts as a case
change.

## Alternatives considered

Only warning on a stale scorecard is cheaper but easy to ignore. Committing full traces would bloat
the repository and could carry private data. Keeping results only outside Git loses them with the
machine.
