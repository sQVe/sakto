# ADR 0055: Keep shared playbooks at the repository root

**Date**: 2026-12-18\
**Status**: Accepted

## Context

Once a procedure is [shared across skills](./0026-share-common-procedures.md), it needs a home that
does not belong to any single skill.

## Decision

Keep skill entries in `skills/` and shared playbooks, with the decision rules they need, in
`playbooks/` at the repository root.

## Consequences

A new caller can link to a playbook without moving it or depending on another skill's folder.

## Alternatives considered

Keeping shared files under one skill would make other skills depend on that skill.
