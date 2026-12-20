# ADR 0035: Focus follow-up checks on repairs

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Starting a fresh review after every fix can keep a change open indefinitely. Each repair to written
guidance can also open new cases, so findings never run out.

## Decision

Fix regressions, unmet requirements and the structural problems in
[ADR 0009](./0009-subtract-before-adding.md), and remove additions the outcome does not need. Check
each repair and the behavior it affects. Consider another broad review only if the repair
substantially expands the scope. When only a platform setting can prevent a failure, such as a race,
narrow the claim and report the risk instead of adding steps. A fix that would change a decision the
user agreed to stops for the user.

## Consequences

Minor suggestions never need a repair. A branch rule that requires resolved conversations can still
hold a merge until the reviewer closes them. Stop reviewing once the defects are fixed and the
affected behavior passes, even if suggestions remain.

## Alternatives considered

Requiring a round with zero findings lets unrelated suggestions restart the review. A fixed round
budget becomes a target: agents spend every round it allows. Stopping when a round raises as many
findings as it fixes halts a normal repair that reveals one new bug, yet misses slow growth.
