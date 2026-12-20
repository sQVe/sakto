# ADR 0075: Merge only the verified head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR can change between the last check and the merge. A long wait can also lose track of what the
user asked for.

## Decision

`full-send` merges or queues only the head it found [ready](./0076-define-a-ready-pr.md). Just
before merging, read the user's request again and confirm it says full send for this task. Pin the
merge to the ready head where the host allows it. Where it cannot, read the head again just before
the merge and stop if it changed.

## Consequences

An unpinned merge still leaves a short gap for another push. The report names the host's limitation.

## Alternatives considered

Trusting the head read at the start of the round leaves a gap as long as the round.
