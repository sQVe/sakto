# ADR 0009: Look for a simpler solution before adding

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Adding another condition can hide a problem caused by an obsolete rule. Agents also add guidance
steps, records and tools that the outcome does not need. A design review once grew a docs-only
change to 12 records, each fix opening new cases. A change can also pass every check and still leave
the code harder to change.

## Decision

Before adding anything, such as code, a guidance step, a record, a setting or a dependency, check
whether removing or simplifying existing logic solves the problem. Review the final diff for
additions the outcome does not need.

Review also reports four structural problems:

- a special case scattered across callers or bolted onto an unrelated flow
- logic outside the layer that owns it
- a near-copy of an existing helper
- a file pushed past the project's size limit

The author judges them like any other finding, by [ADR 0035](./0035-focus-follow-up-checks.md).

## Consequences

Check who still depends on the old behavior before removing it. In a simple trial, Codex and Claude
Code both proposed deleting an obsolete condition with or without this guidance. Its value on harder
tasks remains uncertain.

For example, a filter added in a second `if` beside the allowlist that owns filters moves into that
allowlist before handoff. Split a file past the size limit by responsibility, not to meet a count,
following [Stomme ADR 0042](../stomme/shared/adr/0042-review-signals.md).

## Alternatives considered

A deletion quota rewards smaller diffs even when the new behavior needs more code.

Fixing every structural problem can cost more complexity than it removes. Only reporting them leaves
harm worth fixing in the merged code. A separate structure pass, like Fyr's `structure` skill,
repeats the review ([ADR 0051](./0051-proportional-review.md)) and adds a skill to install and
route.
