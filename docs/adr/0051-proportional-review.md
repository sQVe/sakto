# ADR 0051: Keep review proportional to the change

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A small fix can deserve a second opinion without a broad review of the project.

## Decision

An agent reviewing someone else's change can review it directly. The author needs one independent
reviewer. If none is available, report the gap. Look for concrete defects in the changed behavior,
its dependencies and the evidence that it works. Expand the review only when the change could affect
more of the system.

## Consequences

For a rounding fix, check the intended rule, its callers and the boundary tests. The author checks
any findings and verifies repairs directly.

## Alternatives considered

Automatically assigning a second reviewer repeats work even when the first review has settled the
question.
