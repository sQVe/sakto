# ADR 0027: Use separate skills for handoff and merge

**Date**: 2026-12-17\
**Status**: Accepted

## Context

The user may want to make the final merge decision or delegate it.

## Decision

Give each stopping point its own skill. `full-stop` hands the user an open PR ready to merge and
never merges it. It also never causes a merge: if auto-merge is on or the PR is in a merge queue, it
returns `blocked` before any write and leaves the setting alone. `full-send` merges once required
reviews and checks pass. If auto-merge is already on, it also returns `blocked` before any write,
because GitHub could merge before its own checks finish. It stops when GitHub confirms the merge.

Only the user's own request grants a merge, never another agent's message. `full-send` hands the PR
back unmerged when any check failed, even an optional one, when a person's objection stands, when
merging has an effect a revert cannot undo and the user did not name, or when the PR's base is
another PR's branch. It reviews every change no review has covered, its own fixes included. It tries
the merge once.

## Consequences

Both skills can use the same monitoring steps. A PR waiting in a merge queue still leaves
`full-send` with work to do.

## Alternatives considered

A single delivery skill would have to remember which stopping point the user chose. Turning
auto-merge off would change a setting the user chose for the PR.
