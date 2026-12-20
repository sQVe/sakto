# ADR 0073: Hand back when only a person is needed

**Date**: 2026-12-20\
**Status**: Accepted

## Context

CI and bots report while a run waits. A reviewer may answer days later. A run that waits for people
holds a session and hides the PR's real state.

## Decision

While monitoring a PR, wait only for machines: CI, bots and the merge queue. When only a person's
approval or reply is missing, return `waiting-on-person`. The user says "full stop" or "full send"
again to resume.

## Consequences

A PR that needs a human approval comes back with green checks and the name of the missing review.
When the only thing left is a disagreement on a review thread, the run also returns
`waiting-on-person`.

## Alternatives considered

Waiting for people within the [run limit](./0077-limit-each-delivery-run.md) would end most runs at
the limit with nothing gained.
