# ADR 0055: Keep one source for each piece of guidance

**Date**: 2026-12-18\
**Status**: Accepted

## Context

A procedure can serve several skills. Separate source copies can drift.

## Decision

Keep skill entries in `skills/` and shared procedures, with the decision rules they need, in
`playbooks/` at the repository root. Edit each in one place.

## Consequences

A new caller can link to the same playbook without moving it.

## Alternatives considered

Keeping shared files under one skill would make other skills depend on that skill.
