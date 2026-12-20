# ADR 0076: Define a ready PR by its current head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

`full-stop` hands off a ready PR and `full-send` merges one. A missing check can look like a passing
one. An old result or approval can describe an older head.

## Decision

A PR is ready when every required check has completed and passed on its current head, GitHub reports
that it can merge, and every required approval came after the run's last push. A required check that
has not started after a short grace period is a blocker. A head that changes after the run's first
read and that the run did not push returns `blocked` with the new head.

## Consequences

A repository with no required checks can be ready once GitHub reports it can merge. Minor
suggestions never need a repair ([ADR 0035](./0035-focus-follow-up-checks.md)). On a branch that
requires resolved conversations, an open suggestion leaves the PR `waiting-on-person`. An approval
given before the agent's repair also leaves it `waiting-on-person`.

## Alternatives considered

Counting "no failures" as ready would hand off a PR whose checks never ran. Trusting an approval
given before a repair would hand off code no person saw.
