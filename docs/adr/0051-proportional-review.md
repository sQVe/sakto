# ADR 0051: Keep review proportional to the change

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A small fix can deserve a second opinion without a broad review of the project.

## Decision

Start with one independent reviewer. Look for concrete defects in the changed behavior, its
dependencies and the evidence that it works. Expand the review only when the change could affect
more of the system.

## Consequences

For a rounding fix, check the intended rule, its callers and the boundary tests. The independent
reviewer reports findings without editing. The lead first checks that each finding is valid, then
weighs its likely harm against the fix and the complexity it leaves. A review includes worthwhile
local repairs unless the user asks for a report only. This avoids a second request for a fix the
lead can already justify.

## Alternatives considered

Automatically assigning a second reviewer repeats work even when the first review has settled the
question.
