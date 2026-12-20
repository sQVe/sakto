# ADR 0073: Hand back when only a person is needed

**Date**: 2026-12-20\
**Status**: Accepted

## Context

CI finishes in minutes. A reviewer may answer in days. A run that waits for people holds a session
and hides the PR's real state.

## Decision

While monitoring a PR, wait only for machines: CI, bots and the merge queue. When only a person's
approval or reply is missing, return `waiting-on-person`. The user says "full stop" or "full send"
again to resume.

Limit each run to 2 hours, counted from the first read of the PR and including repairs and queue
time. Rerun a failed check at most once. Treat a required check that never starts as a blocker. Wait
with the harness's own PR or background wait, such as T3 Code's PR watch
([ADR 0007](./0007-support-t3-code.md)). Never write a polling loop. When the harness cannot wait,
return the current state instead of claiming to watch.

## Consequences

A PR that needs a human approval comes back with green checks and the name of the missing review.
Slow CI or a busy merge queue can end a run at the limit. The report then says what is pending and
whether the PR is still queued and may merge later.
[ADR 0050](./0050-reassess-after-two-failed-repairs.md) still limits repeated repairs.

## Alternatives considered

Waiting for people within the limit would end most runs at the limit with nothing gained. No limit
would let a stuck check hold a session indefinitely. A bundled wait script, like the one tstack's
`babysit-pr` skill ships, would add a runtime dependency and installer support for files other than
Markdown. Revisit it if live trials show harnesses cannot wait reliably.
