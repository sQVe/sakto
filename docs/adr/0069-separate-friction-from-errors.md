# ADR 0069: Separate friction from material errors

**Date**: 2026-12-19\
**Status**: Accepted

## Context

A reply can ask an unnecessary question while preserving every constraint. Another can silently
change the scope of the work. One combined score hides the difference.

## Decision

Grade meaning, stopping and observed actions separately from conversational friction. Keep explicit
requirements binding. Write a rubric's requirements as the decision, evidence and stopping point the
user needs, not as wording. Require a specific mention only when the user asked for that wording or
when leaving it out could lead to a wrong action. Record uncertainty when the evidence cannot settle
a grade.

Rule out a candidate for any major error or boundary violation in its own behavior, even when a
baseline shares it or the rubric missed it. Apply this to regressions and fresh comparisons. When
the skill correctly declines, assess the caller's answer separately.

## Consequences

A comparison can show a gain in clarity alongside a loss in correctness. Maintainers must report
both before deciding whether to adopt a change.

## Alternatives considered

A weighted total lets small improvements mask a new material error.
