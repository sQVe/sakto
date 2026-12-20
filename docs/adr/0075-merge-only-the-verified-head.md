# ADR 0075: Merge only the verified head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR can change between the last check and the merge. A long wait can also lose track of what the
user asked for.

## Decision

`full-send` merges or queues only the head it found [ready](./0076-define-a-ready-pr.md), pinned to
that head. Just before merging, read the user's request again and confirm it says full send for this
task. When the host cannot pin the merge to a head, return `blocked` and name the limitation.

## Consequences

The user merges by hand on a host that cannot pin. No push between the last check and the merge can
land unverified.

## Alternatives considered

Reading the head again just before an unpinned merge narrows the gap for another push but does not
close it.
