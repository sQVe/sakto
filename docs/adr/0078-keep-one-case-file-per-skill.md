# ADR 0078: Keep one case file per skill

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Every skill needs [repeatable evals](./0067-require-live-skill-evidence.md), but only `investigate`
has a registered suite. The other skills have journeys of varying shape, and nothing stops a skill
from shipping without cases.

## Decision

Give each skill one case file at `verification/journeys/<skill>.md` and run its cases by hand. The
repository check fails for a directory under `skills/` without one. Each file holds one of two kinds
of cases.

- Conversation cases give the prompt, prior messages, expected decision, forbidden actions and
  rubric.
- Editing cases give the fixture, the paths the agent may change and an outcome check that does not
  rely on the agent's report.

A file points to a registered suite instead of copying its cases.

## Consequences

Adding a skill means writing its cases first. The check proves only that the file exists. A reviewer
judges whether its cases are complete.

## Alternatives considered

Registering every skill in the TypeScript runner would need live adapters, editing sandboxes and
fixtures for reply-only skills before any case could run.
