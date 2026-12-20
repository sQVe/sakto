# ADR 0082: Confirm the request before merging

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A run can wait up to two hours. The harness may summarize the conversation in that time and lose
what the user asked for and the skill's rules.

## Decision

Just before `full-send` merges or queues a PR, read the user's request and the `full-send` skill
again. Continue only if the request says full send for this task and the reloaded skill still allows
the merge ([ADR 0021](./0021-scope-delivery-to-the-request.md)). Otherwise return the PR as
`full-stop` would.

## Consequences

A run that lost its request or the skill's merge rules hands back a ready PR instead of merging it.

## Alternatives considered

Trusting the permission read at the start of the run would let a summary that dropped or blurred the
request, or the skill's rules, still lead to a merge.
