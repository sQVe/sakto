# ADR 0075: Merge only through the host's merge or merge queue

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR or its base can change between the last check and the merge. Branch rules, required checks and
merge queues exist to close that gap, and the repository owner sets them. On a branch with a merge
queue, `gh pr merge` turns on auto-merge when required checks have not passed yet. GitHub refuses
`gh pr merge` for a PR in a stack and merges it only through its asynchronous merge API, together
with every open PR below it.

## Decision

`full-send` merges only through the host's own merge or merge queue. Pin the merge or queue entry to
the head it checked where the host allows it. Never bypass a branch rule, use an admin merge or turn
on auto-merge. For a stack, call the asynchronous merge API with the head of the highest PR to
merge. Run the merge command only after every required check passed on that head. Leave races
between the last read and the merge to the repository's branch rules.

## Consequences

A repository that needs a merge to match its checks exactly should require up-to-date branches or a
merge queue. Without them, a push between the run's last read and the merge can land.

One head covers a whole stack only because GitHub requires each branch to contain the one below it:
a push to a lower PR breaks that, and GitHub refuses the merge.

## Alternatives considered

`gh stack merge` is shorter, but it cannot pin the head, and it reads a bare number as a stack
before it reads it as a PR.

Closing every race in the skill would duplicate branch rules and still miss pushes the host does not
report in time. Bypassing rules would merge what the owner chose to block. Auto-merge would let the
host merge after the run handed back, with nobody checking the head.
