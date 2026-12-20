# ADR 0077: Repair a PR forward without weakening checks

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR the user names may hold another author's commits. A failing check is easiest to pass by making
it check less.

## Decision

Add repairs to a PR as new commits. Never force-push or rewrite its history. Never skip a test,
raise a timeout, edit CI configuration or loosen a check to make it pass. Fix the cause or return
`blocked`.

## Consequences

A PR that cannot be repaired without a rewrite or a weaker check returns `blocked` with the
evidence.

## Alternatives considered

Rebasing and force-pushing gives a cleaner history but can drop another author's work. Loosening a
check would report a ready PR whose proof no longer covers the behavior.
