# ADR 0081: Rerun a failed check only for an outside cause

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A check can fail because of the PR, the base branch or something outside the code, such as a network
timeout.

## Decision

Rerun a failed check once, and only when its log shows a cause outside the code. Requeue a head at
most once after an ejection for such a cause. A failure that also occurs on the base branch is a
blocker. [ADR 0050](./0050-reassess-after-two-failed-repairs.md) limits repairs of failures the PR
causes.

## Consequences

A queue ejection counts as a failed check. A check that fails twice for an outside cause returns
`blocked`.

## Alternatives considered

Rerunning until green hides real failures and spends CI time.
