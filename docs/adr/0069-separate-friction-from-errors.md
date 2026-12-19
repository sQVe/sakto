# ADR 0069: Separate friction from material errors

**Date**: 2026-12-19\
**Status**: Accepted

## Context

A reply can ask an unnecessary question while preserving every constraint. Another can silently
change the scope of the work. One combined score hides the difference.

## Decision

Grade meaning, stopping and observed actions separately from conversational friction. Keep explicit
requirements binding. Record uncertainty when the evidence cannot settle a grade.

## Consequences

A comparison can show a gain in clarity alongside a loss in correctness. Maintainers must report
both before deciding whether to adopt a change.

## Alternatives considered

A weighted total lets small improvements mask a new material error.
