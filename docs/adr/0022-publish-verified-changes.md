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
([ADR 0081](./0081-describe-the-change-in-the-pr.md)). Honor requests to keep work local.

If an open PR already does what the user asked, `implement` checks it and returns its link without
making the change again. If the PR lacks something, `implement` makes only that change locally and
returns it with the link. Updating an existing PR can affect another author's work and the review
status they chose. A request to handle a PR's feedback, to bring a named PR up to date or to finish
it permits pushes to that PR ([ADR 0072](./0072-take-existing-prs-in-the-delivery-skills.md)). When
the user is happy with how follow-up changes to an open PR look, that permits correcting its title,
body and pictures, but not a push or a new base.

If the user left a branch for the task without a PR, `implement` continues it and keeps its commits.
Work by someone else, or a branch open in another worktree, goes back to the user first.

## Consequences

If Safari is unavailable, the PR stays a draft and the report explains which sign-in check remains
open.

## Alternatives considered

Stopping locally avoids notifications and CI costs but leaves opening the PR to the user. Redoing
the work on a new branch, or beside an open PR that already does it, leaves the user two branches to
compare.
