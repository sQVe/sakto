# ADR 0074: Answer review threads on the PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Reviewers need to know what happened to their comments. Some repositories block a merge until every
conversation is resolved.

## Decision

Reply on each review thread the run acts on. Resolve only threads the agent fixed, and only after
the fix commit is on the PR. Leave questions and disagreements open for the reviewer.

## Consequences

A reviewer sees "Fixed in 1a2b3c4." on a fixed thread and a short reason on a declined one.

## Alternatives considered

Replying without resolving would stall merges on repositories that require resolved conversations.
Posting nothing would leave reviewers to diff the PR to learn what changed. Resolving every thread
would close a reviewer's open question for them.
