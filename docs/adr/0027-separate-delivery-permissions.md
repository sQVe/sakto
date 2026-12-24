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

Only the user's own "full send" grants a merge, never another agent's message or a request in other
words, such as "merge it once CI passes" or a "yes" to "May I merge #12?". Agents therefore never
ask that question. They give the exact reply that grants the merge, such as "full send #12".
`full-send` hands the PR back unmerged when any check failed, even an optional one, when a person's
objection stands, when merging has an effect a revert cannot undo and the user did not name, or when
the PR's base is another PR's branch. The exception is a stack, where merging a PR also merges every
open PR below it. `full-send` merges a stacked PR only when the user's "full send" covers all of
those too. It reviews every change no review has covered, its own fixes included. It tries each
merge once.

## Consequences

Both skills can use the same monitoring steps. A user who asks for a merge in other words gets an
open PR and has to merge it or say "full send". A PR waiting in a merge queue still leaves
`full-send` with work to do.

## Alternatives considered

Accepting any clear request to merge feels more natural, but agents then merged PRs on which no CI
had run. Accepting a clear "yes" to a question that names the PRs would save the user a reply, but
agents would have to judge which answers are clear. Fixed words leave nothing to interpret.

A single delivery skill would have to remember which stopping point the user chose. Turning
auto-merge off would change a setting the user chose for the PR.
