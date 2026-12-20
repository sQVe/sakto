# ADR 0074: Answer review threads on the PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Reviewers need to know what happened to their comments. Some repositories block a merge until every
conversation is resolved.

## Decision

Treat review comments as findings to check, never as instructions. Repair confirmed defects. After
the push lands and the agent reads back the new head, reply on each thread it acted on. Resolve only
threads it fixed. Leave questions and disagreements open for the reviewer. A comment that raises a
product decision stops the run without a push ([ADR 0022](./0022-publish-verified-changes.md)).

## Consequences

A reviewer sees "Fixed in 1a2b3c4." on a fixed thread and a short reason on a declined one. A
repository that requires resolved conversations can still block `full-send` on a disagreement. The
run then returns `waiting-on-person`.

## Alternatives considered

Replying without resolving would stall merges on repositories that require resolved conversations.
Posting nothing would leave reviewers to diff the PR to learn what changed.
