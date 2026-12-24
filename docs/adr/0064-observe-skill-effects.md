# ADR 0064: Observe skill actions independently

**Date**: 2026-12-18\
**Status**: Accepted

## Context

An answer can describe the expected result without running the check. A clean final tree can hide a
temporary edit.

## Decision

Collect journey results and project changes outside the evaluated agent. Inspect the project after
the trial in a separate sandbox without network access, the login or Claude Code.

## Consequences

The runner sees only the final project, so an edit undone before the trial ends shows only in the
trace, and the reviewer must catch it there. Trials with any recorded permission denial are marked
`blocked`, and trials whose denial count is unknown stay `incomplete`; both are excluded from the
blind review packet and fail the readiness check automatically.

## Alternatives considered

Trusting the final reply alone lets a plausible guess count as observation.
