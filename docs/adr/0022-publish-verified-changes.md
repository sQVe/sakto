# ADR 0022: Publish verified changes for review

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Users review changes on GitHub. Asking for a PR after every fix adds an extra step.

## Decision

An unresolved product decision stops delivery at any stage. Keep partial edits intact locally and
return the decision to the caller without publishing. Draft PRs are only for changes whose intended
behavior is settled.

By default, `implement` opens a pull request ready for review after verifying a change. If
verification is incomplete, open a draft PR and name the missing evidence in the report to the user
([ADR 0079](./0079-describe-the-change-in-the-pr.md)). Honor requests to keep work local.

If the task already has a PR, return the local changes and the PR link to the caller. Updating an
existing PR can affect another author's work and the review status they chose.

## Consequences

If Safari is unavailable, the PR stays a draft and the report explains which sign-in check remains
open.

## Alternatives considered

Stopping locally avoids notifications and CI costs but leaves opening the PR to the user.
