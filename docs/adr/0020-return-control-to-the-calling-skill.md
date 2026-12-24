# ADR 0020: Let the caller choose the next step

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A bug fix can stand alone or be part of a larger workflow.

## Decision

Each skill completes its own work and returns evidence or a blocker to the agent or skill that
called it. The caller decides what happens next.

A skill that receives a request outside its stopping point returns the whole request unchanged. When
the skill and its caller share one session, the return ends the skill's work, not the turn. The
agent then chooses the right skill or answers directly
([ADR 0004](./0004-choose-a-skill-by-outcome.md)), within the original request's scope
([ADR 0021](./0021-scope-delivery-to-the-request.md)). A turn ends early only when a person is
needed, for example to name a missing reference. If a live run shows a skill ending the turn on a
hand-back, state this clarification in that skill instead of repeating it everywhere.

## Consequences

For "Full stop. Fix login", `implement` returns the PR and evidence. The calling skill then monitors
the PR until it is ready to merge, waits only on a person, or is blocked.

For "Catch me up and fix the export bug", `catch-up` runs no lookup and the agent selects
`implement` for the whole request. For "Huddle on PR #12's code", `huddle` starts no helper. The
agent may review the PR itself but must not call one view a huddle.

## Alternatives considered

Having each skill start the next one would make it hard to reuse a step on its own.

Ending the turn on every return would answer a misrouted request with the request itself, so the
user would have to ask again.
