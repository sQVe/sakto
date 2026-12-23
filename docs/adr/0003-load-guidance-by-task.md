# ADR 0003: Load guidance by task

**Date**: 2026-12-17\
**Status**: Accepted

## Context

An agent investigating a bug has no use for instructions on publishing a fix.

## Decision

Read the selected skill. Load a playbook only when the task calls for it.

## Consequences

The agent has less unrelated text to read, but a missed reference can leave a gap.

## Alternatives considered

Loading all guidance up front avoids missed references at the cost of reading it on every task.
