# ADR 0080: Publish existing work and update the user's PRs with `pr`

**Date**: 2026-12-20\
**Status**: Accepted

## Context

`implement` makes a change and opens its PR. When the task already has a PR, it returns the local
changes instead, because an update can affect another author's work and the review status they chose
([ADR 0022](./0022-publish-verified-changes.md)). Users also have work they made themselves, and PR
bodies that no longer match their head.

## Decision

`pr` publishes work already on the branch and stops at publication. It updates a PR only when the
user wrote it or names it. It adds commits and never rewrites history
([ADR 0077](./0077-repair-forward.md)). It rewrites the title and body to match the new head and
keeps accurate text a person wrote.

`pr` checks and reviews the work as `implement` does but changes no project files. A failing check,
an incomplete review or a defect makes the PR a draft. A status the user names wins, but `pr` asks
before it marks a PR ready over a blocker. `implement` keeps returning an existing PR to the caller.

## Consequences

"Open a PR for this" and "Mark #42 ready" reach publication without a code change. A stale body gets
fixed when the user runs `pr` on its PR. Reviewing work the user wrote costs a review run.

## Alternatives considered

Returning the link for every existing PR would leave stale bodies in place. Running checks without
review would publish agent instructions no one reviewed.
