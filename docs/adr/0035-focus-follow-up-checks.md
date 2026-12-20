# ADR 0035: Focus follow-up checks on repairs

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Starting a fresh review after every fix can keep a change open indefinitely. Each repair to written
guidance can also open new cases, so findings never run out.

## Decision

Fix confirmed defects in the requested outcome. Check each repair and the behavior it affects.
Consider another broad review only if the repair substantially expands the scope. When guidance
cannot prevent a failure, such as a race that only a platform setting closes, report the risk
instead of adding steps. When a round of repairs raises at least as many new findings as it fixes,
stop and test the assumption behind the approach, as for
[failed repairs](./0050-reassess-after-two-failed-repairs.md).

## Consequences

Minor suggestions never block delivery. Stop reviewing once the defects are fixed and the affected
behavior passes, even if suggestions remain.

## Alternatives considered

Requiring a round with zero findings lets unrelated suggestions restart the review. A fixed round
budget becomes a target: agents spend every round it allows.
