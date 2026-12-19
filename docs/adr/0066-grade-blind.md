# ADR 0066: Grade explanations without revealing the revision

**Date**: 2026-12-18\
**Status**: Accepted

## Context

Two answers can cite the same observations but differ in whether the claimed cause follows. Knowing
which answer came from the proposed change can bias that judgment.

## Decision

Check observable requirements automatically. Give the reviewer the rubric, reply and observations
under a trial ID that hides the revision. Withhold the plan, revision labels and order until the
reviewer records a decision and reason.

Calibrate graders with examples written independently of the versions under test. Keep labels and
run order hidden. A distinctive reply style can still reveal a version.

## Consequences

An unsupported explanation can fail even with a valid journey. Answers awaiting judgment stay
pending.

## Alternatives considered

Scoring by keywords rewards naming a likely cause even when the evidence leaves several explanations
open.
