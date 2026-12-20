# ADR 0076: Define a ready PR by its current head

**Date**: 2026-12-20\
**Status**: Accepted

## Context

`full-stop` hands off a ready PR and `full-send` merges one. A missing check can look like a passing
one, and an old result can describe an older head.

## Decision

A PR is ready when every required check has completed and passed on its current head, GitHub reports
that it can merge, and no required review or blocking conversation remains. A required check that
has not started after a short grace period is a blocker. A head that changes after the run's first
read and that the run did not push stops the run.

## Consequences

A repository with no required checks can be ready once GitHub reports it can merge. Minor
suggestions never block readiness ([ADR 0035](./0035-focus-follow-up-checks.md)).

## Alternatives considered

Counting "no failures" as ready would hand off a PR whose checks never ran.
