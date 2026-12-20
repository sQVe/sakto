# ADR 0074: Answer review threads on the PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Reviewers need to know what happened to their comments. Some repositories block a merge until every
conversation is resolved.

## Decision

In every round, read all open threads and failing checks before any repair. Check each review
comment as a finding and reply on its thread. Claim a fix or resolve a thread only after reading
back the PR's head and finding the fix commit in it. Resolve only threads the agent fixed. Leave
questions and disagreements open for the reviewer.

## Consequences

A reviewer sees "Fixed in 1a2b3c4." on a fixed thread and a short reason on a declined one. A
comment that raises a product decision stops the run before any push
([ADR 0022](./0022-publish-verified-changes.md)).

## Alternatives considered

Replying without resolving would stall merges on repositories that require resolved conversations.
Posting nothing would leave reviewers to diff the PR to learn what changed.
