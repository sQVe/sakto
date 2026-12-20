# ADR 0076: Define a ready PR by its current head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

`full-stop` hands off a ready PR and `full-send` merges one. A missing check can look like a passing
one. An old result or approval can describe an older head.

## Decision

A PR is ready when every required check has completed and passed on its current head, GitHub reports
that it can merge, and every required approval covers that head. An approval covers the head only
when GitHub records it on that head commit. A required check that has not started after a short
grace period is a blocker. A head that changes after the run's first read and that the run did not
push returns `blocked` with the new head.

## Consequences

A repository with no required checks can be ready once GitHub reports it can merge. Minor
suggestions never need a repair ([ADR 0035](./0035-focus-follow-up-checks.md)). When checks have
finished and only an approval on an older head, or an open suggestion on a branch that requires
resolved conversations, remains, the PR is `waiting-on-person`.

## Alternatives considered

Counting "no failures" as ready would hand off a PR whose checks never ran. Trusting an approval
given on an earlier head, by this run or an earlier one, would hand off code no person saw.
