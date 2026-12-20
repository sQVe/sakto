# ADR 0080: Review a PR this task did not write before merging it

**Date**: 2026-12-20\
**Status**: Accepted

## Context

"Full send on #42" can reach a PR whose code the agent never saw. Its existing reviews may not meet
the project's standard.

## Decision

Before `full-send` merges or queues a PR this task did not write, review its whole diff through the
[verify-change playbook](../../playbooks/verify-change.md). A confirmed defect that stays unfixed,
or a verification gap, blocks the merge and the queue entry.

## Consequences

Merging a teammate's PR takes a full review even when GitHub already shows approvals.

## Alternatives considered

Trusting the PR's existing approvals would let the agent merge code that no check in this run
covered.
