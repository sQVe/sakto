# ADR 0075: Merge only the verified head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR can change between the last check and the merge. An approval can predate the code it covers.

## Decision

`full-send` merges or queues only the head it found [ready](./0076-define-a-ready-pr.md). Pin the
merge to that head where the host allows it. Where it cannot, read the head again just before the
merge and stop if it changed.

Before merging a PR this task did not write, review its whole diff through the
[verify-change playbook](../../playbooks/verify-change.md). If the agent's own push came after the
last required approval, return `waiting-on-person`.

## Consequences

An unpinned merge still leaves a short gap for another push. The report names the host's limitation.

## Alternatives considered

Trusting the head read at the start of the round leaves a gap as long as the round. Trusting an
approval given before a repair would merge code no person saw.
