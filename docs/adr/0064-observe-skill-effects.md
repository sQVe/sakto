# ADR 0064: Observe skill actions independently

**Date**: 2026-12-18\
**Status**: Accepted

## Context

An answer can describe the expected result without running the check. A clean final tree can hide a
temporary edit.

## Decision

Collect journey results and project changes outside the evaluated agent. Inspect the project after
the trial in a separate sandbox. Let lab commands record what they observed or served, and count a
record only when the trace shows the call that produced it.

## Consequences

A read-only trial mounts the project read-only, so no edit lands, and an attempted file write still
fails it. Include the harness's permission denial count in blind evidence when available. Any
recorded denial blocks a valid trial even when a reviewer approves the reply. A missing count
remains unknown. Browser readiness alone cannot establish that the agent exercised login.

## Alternatives considered

Trusting the final reply alone lets a plausible guess count as observation.
