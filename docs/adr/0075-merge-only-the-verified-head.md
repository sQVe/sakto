# ADR 0075: Merge only the verified head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR can change between the last check and the merge. Its base can change too, and then the checks
no longer describe what the merge produces.

## Decision

`full-send` merges or queues only the head it found [ready](./0076-define-a-ready-pr.md), pinned to
that head. When the host cannot pin a merge or a queue entry to a head, return `blocked` and name
the limitation. Before a direct merge, read the base again. When it moved after the required checks
ran, return `blocked` with both base commits. A merge queue tests the PR on the current base, so a
queue entry needs no base check.

## Consequences

The user merges by hand on a host that cannot pin. No push to the PR or its base between the last
check and the merge can land unverified. On a busy base without a merge queue, `full-send` blocks
more often.

## Alternatives considered

Reading the head again just before an unpinned merge narrows the gap for another push but does not
close it. Updating the PR from the moved base and checking again would keep the run going, but it
adds a push that [ADR 0078](./0078-repair-forward.md) allows only for conflicts or rules, and can
chase a busy base until the time limit.
