# ADR 0082: Confirm the request before merging

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A run can wait up to two hours. The harness may summarize the conversation in that time and lose
what the user asked for.

## Decision

Just before `full-send` merges or queues a PR, read the user's request again. Continue only if it
says full send for this task ([ADR 0021](./0021-scope-delivery-to-the-request.md)). Otherwise return
the PR as `full-stop` would.

## Consequences

A run that lost its request hands back a ready PR instead of merging it.

## Alternatives considered

Trusting the permission read at the start of the run would let a summary that dropped or blurred the
request still lead to a merge.
