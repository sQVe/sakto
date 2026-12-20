# ADR 0083: Never weaken a check to make it pass

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A failing check is easiest to pass by making it check less.

## Decision

When repairing a PR, never skip a test, raise a timeout, edit CI configuration or loosen a check to
make it pass. Fix the cause or return `blocked`.

## Consequences

A flaky test that only passes with a longer timeout returns `blocked` with the evidence.

## Alternatives considered

Loosening a check would report a ready PR whose proof no longer covers the behavior.
