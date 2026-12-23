# ADR 0084: Split work into PRs by idea, not size

**Date**: 2026-12-23\
**Status**: Accepted

## Context

One PR per task can mix a refactoring with the feature that needs it, or grow too large to follow. A
line count alone cannot tell whether a diff is easy to review.

## Decision

Give each PR one idea, and make it work and pass its checks alone. Plan the split before editing,
because taking a finished diff apart is harder. A size of about 400 source lines only prompts the
agent to look for a split. It never forces one. Stack only parts that build on each other
([ADR 0082](./0082-stack-dependent-prs.md)).

The agent splits without asking. For a finished branch, `pr` only suggests a split, because
splitting rewrites the user's commits. `full-send` keeps one PR, because the user has chosen not to
review before the merge. `full-stop` gets every PR ready.

## Consequences

A task can produce several PRs, each with its own review and checks. A fix to a lower PR means
updating those above it. In a project of mostly prose, the size prompt rarely applies, so the
one-idea rule does the work.

## Alternatives considered

A hard limit is easy to check but forces splits that make no sense alone, and lets a small mixed PR
through. A limit of 1,000 lines comes too late to help the reviewer. Splitting only through tickets
leaves direct requests as large, mixed PRs. Checking only when publishing is too late to plan.
