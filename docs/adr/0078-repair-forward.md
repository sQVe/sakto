# ADR 0078: Repair a PR forward without weakening checks

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR the user names may hold another author's commits. A failing check is easiest to pass by making
it check less.

## Decision

Add repairs to a PR as new commits. Never force-push, rewrite its history or pull in commits the run
did not review. Update an out-of-date branch only when a branch rule requires it. Send every repair
through the [verify-change playbook](../../playbooks/verify-change.md). Never skip a test, raise a
timeout or loosen a check to make it pass.

## Consequences

A PR that cannot be updated without a rewrite returns `blocked`. Repair history stays readable for
reviewers.

## Alternatives considered

Rebasing and force-pushing gives a cleaner history but can drop another author's work.
