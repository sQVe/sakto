# ADR 0079: Gate each skill on a committed scorecard

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Live results lived in session scratchpads and PR descriptions. Some were lost, and nothing stopped a
skill from changing without a rerun. A model upgrade left no earlier result to compare against.

## Decision

After a live run is reviewed, commit a small scorecard to `verification/evals/results/<skill>/`. It
records the skill commit, hashes of the skill bundle and of its cases, the harness, CLI version,
model, effort, grading revision, a hash of every installed skill and each trial's verdict, failed
checks and review. Keep only the two newest full scorecards per skill, from runs of every case the
suite had at the time, and delete the rest when committing a new one. Keep the run's plan, traces,
patches and reviews outside Git in `~/.local/share/sakto/evidence/`, with a copy of the cases as
they ran. Redact the login's secrets and the account's email address from saved output, and never
save a profile or login file there. Scoring refuses a run with missing, extra or foreign trials, or
whose saved cases no longer match its manifest.

Before a skill PR is marked ready, run `pnpm run evals check`. It fails for a skill with a suite
unless its newest scorecard matching the current bundle and case hashes and grading revision has a
trial for every case. A pass counts only with a passing review, every check true and no permission
denials. A missing, incomplete or blocked trial, a failed check, a permission denial or a missing
review fails the check. A trial that failed only its review keeps its `fail` verdict but doesn't
fail the check. The check lists it with the skill, case and the reviewer's reason, and the owner
accepts it or sends it back before merging. Changing the skill, any guidance it links or its cases
therefore requires a new live run. The case hash covers the case file's words, which hold the
rubric, the suite's source and each case as the runner sees it: prompts, setup and fixture files. It
ignores whitespace in the case file and leaves out test files. Each scorecard has its own format
version. The repository check stays offline: it checks that each scorecard sits under its skill and
that every pass agrees with its review, checks and denials.

## Consequences

Anyone can rerun a skill months later and compare with `pnpm run evals compare <skill>`, against the
previous scorecard. Comparing with an older run means reading its scorecard in Git. Both checks stay
offline because they compare hashes and never start a model. A one-word edit to a shared playbook
can require reruns for every skill with a suite that links it, and so can any wording change to its
case file. Reflowing the case file does not. A skill PR can still merge stale if nobody runs the
readiness check. A serious mistake that only the review catches no longer blocks by itself, so it
depends on the owner reading the listed misses before merging.

## Alternatives considered

Requiring every case to pass its review on one try failed correct work on borderline wording calls,
a different case on each rerun. A pass-rate threshold or a file recording each acceptance would add
rules and state for the same owner judgment.

Only warning on a stale scorecard is cheaper but easy to ignore. Failing the repository check on a
stale scorecard blocked every unrelated commit until a live rerun, and kept skills without a suite
on an exemption list. Committing full traces would bloat the repository and could carry private
data. Keeping results only outside Git loses them with the machine.
