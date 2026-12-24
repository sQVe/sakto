# ADR 0007: Prefer T3 Code capabilities when available

**Date**: 2026-12-17\
**Status**: Accepted

## Context

We run our agents through T3 Code, an orchestrator that connects multiple harnesses.

## Decision

When T3 Code is available, prefer its native capabilities for work such as delegating a task or
monitoring a PR.

Prefer the T3 browser for interactive checks, screenshots and recordings when it supports the
requested environment and [isolation](./0049-isolate-verification-data.md). This lets the user
follow the check and see [visual evidence](./0033-present-visual-evidence.md) in the same workspace.

## Consequences

Users can switch harnesses within T3 without setting up a separate integration, while skills stay
[harness-neutral](./0006-harness-neutral-skills.md).

## Alternatives considered

Relying only on each harness would miss capabilities shared across agents in T3.
