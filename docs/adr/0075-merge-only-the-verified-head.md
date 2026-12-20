# ADR 0075: Merge only the verified head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR can change between the last check and the merge.

## Decision

`full-send` merges or queues only the head it found [ready](./0076-define-a-ready-pr.md), pinned to
that head. When the host cannot pin a merge or a queue entry to a head, return `blocked` and name
the limitation.

## Consequences

The user merges by hand on a host that cannot pin. No push between the last check and the merge can
land unverified.

## Alternatives considered

Reading the head again just before an unpinned merge narrows the gap for another push but does not
close it.
