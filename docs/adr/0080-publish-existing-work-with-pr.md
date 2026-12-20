# ADR 0080: Publish existing work and update the user's PRs with `pr`

**Date**: 2026-12-20\
**Status**: Accepted

## Context

`implement` leaves an existing PR untouched ([ADR 0022](./0022-publish-verified-changes.md)). Users
also have work of their own to publish and PRs whose bodies no longer match their head.

## Decision

`pr` publishes work already on the branch. It updates a PR only when the user wrote it or names it,
adds commits only ([ADR 0077](./0077-repair-forward.md)) and rewrites the body to match the head. It
checks and reviews the work like `implement` but edits no project files, so a gap makes a draft.

## Consequences

Stale PR bodies get fixed. Reviewing work the user wrote costs a review run.

## Alternatives considered

Returning every existing PR to the user would leave stale bodies in place.
