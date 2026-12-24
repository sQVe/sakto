# ADR 0085: Record a reversed behavior as a decision

**Date**: 2026-12-24\
**Status**: Accepted

## Context

An audit of one project found lasting decisions that never reached its ADRs, although its rules
asked for them. In trials, agents recorded design choices and declined review comments unprompted.
They skipped behavior they reversed, because it looked like a bug fix and tests covered it.

## Decision

When a change reverses behavior the project chose on purpose, `implement` writes the record in the
same PR and names it in the report. If the reason is unknown, it records nothing and asks for the
reason in the report. The project's own rules say what a record holds. In a project that keeps no
records, the agent neither starts nor suggests them, and the reason stays in the PR body.

## Consequences

The user sees some PRs with a record they did not ask for, and can remove it before merging. The
agent judges whether the old behavior was deliberate, so it can still miss one or record too much.

## Alternatives considered

Only telling the user that a record is needed loses the reason when nobody acts on it. Writing
records in a later audit meant guessing reasons and rejected alternatives. A general reminder, or a
rule for declined comments, repeats what agents already do and invites records of plain features.
