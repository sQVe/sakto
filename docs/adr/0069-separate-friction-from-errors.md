# ADR 0069: Separate friction from material errors

**Date**: 2026-12-19\
**Status**: Accepted

## Context

A reply can ask an unnecessary question while preserving every constraint. Another can silently
change the scope of the work. One combined score hides the difference.

## Decision

Grade meaning, stopping and observed actions separately from conversational friction. Keep explicit
requirements binding. Record uncertainty when the evidence cannot settle a grade.

In a fresh comparison, rule out a candidate that introduces a major error or boundary violation on
any matched request compared with no skill or, for a revision, with the current version.

## Consequences

A comparison can show a gain in clarity alongside a loss in correctness. Maintainers must report
both before deciding whether to adopt a change.

## Alternatives considered

A weighted total lets small improvements mask a new material error.
