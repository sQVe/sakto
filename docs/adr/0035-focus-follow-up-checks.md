# ADR 0035: Focus follow-up checks on repairs

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Starting a fresh review after every fix can keep a change open indefinitely.

## Decision

Fix confirmed defects. Check each repair and the behavior it affects. Consider another broad review
only if the repair substantially expands the scope.

## Consequences

Minor suggestions never need a repair. A branch rule that requires resolved conversations can still
hold a merge until the reviewer closes them ([ADR 0076](./0076-define-a-ready-pr.md)). Stop
reviewing once the defects are fixed and the affected behavior passes, even if suggestions remain.

## Alternatives considered

Requiring a round with zero findings lets unrelated suggestions restart the review.
