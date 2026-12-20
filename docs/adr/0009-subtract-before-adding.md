# ADR 0009: Look for a simpler solution before adding

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Adding another condition can hide a problem caused by an obsolete rule. Agents also add guidance
steps, records and tools that the outcome does not need. A design review once grew a docs-only
change to 12 records, each fix opening new cases.

## Decision

Before adding anything, such as code, a guidance step, a record, a setting or a dependency, check
whether removing or simplifying existing logic solves the problem. Review the final diff for
additions the outcome does not need.

## Consequences

Check who still depends on the old behavior before removing it. In a simple trial, Codex and Claude
Code both proposed deleting an obsolete condition with or without this guidance. Its value on harder
tasks remains uncertain.

## Alternatives considered

A deletion quota rewards smaller diffs even when the new behavior needs more code.
