# ADR 0030: Reconsider the playbook when the work changes

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A login failure may turn out to be a timeout caused by a slow query.

## Decision

When new evidence changes the kind of work, check whether another playbook fits better. Keep the
original goal and permissions.

## Consequences

If a performance playbook is added, an agent investigating a timeout can switch to it to measure the
query. A request for an explanation still ends without edits.

## Alternatives considered

Sticking with the first playbook can leave the agent guessing about the cause.
