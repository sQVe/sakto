# ADR 0075: Merge only the verified head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR can change between the last check and the merge. A missing check can look like a passing one.

## Decision

A PR is ready only when every required check completed and passed on its current head, it can merge,
and nothing is left open. `full-send` then merges or queues that exact head, pinned where the host
allows. It uses the merge queue when the base branch requires it. Otherwise it uses the only allowed
method, or the method recent merges into the base used. It never bypasses a branch rule.

Before merging a PR this task did not write, review its whole diff through the
[verify-change playbook](../../playbooks/verify-change.md). If the agent's own push came after the
last required approval, return `waiting-on-person`. Any head the run did not push stops it.

## Consequences

`full-send` stops when GitHub reports the PR merged and gives the merge commit. A PR ejected from
the queue counts as a failing check. If the host cannot pin the head, the report says so.

## Alternatives considered

Re-reading the head just before an unpinned merge leaves a gap for another push. Trusting an
approval given before a repair would merge code no person saw.
