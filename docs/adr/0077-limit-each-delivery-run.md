# ADR 0077: Limit each delivery run to two hours

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Slow CI and merge queues can keep a run waiting. A stuck check can keep it waiting forever.

## Decision

Limit each `full-stop` or `full-send` run to 2 hours. Count from the first read of the PR, and
include repairs and queue time. When the limit ends the run or the harness cannot wait, return
`blocked` with what is pending. Waiting is the harness's job
([ADR 0008](./0008-delegate-orchestration.md)).

## Consequences

The report says whether the PR is still queued and may merge later.

## Alternatives considered

No limit would let a stuck check hold a session indefinitely. A bundled wait script, like
[tstack's `babysit-pr`](https://github.com/t3dotgg/tstack/tree/main/skills/babysit-pr), would add a
runtime dependency and installer support for files other than Markdown. Revisit it if live trials
show harnesses cannot wait reliably.
