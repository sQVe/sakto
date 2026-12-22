# ADR 0072: Take existing PRs in the delivery skills, not a babysit skill

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A user may ask to finish a PR that already exists, not only a new task. Finishing it ends at the
same points as `full-stop` and `full-send`: a ready PR or a merged one.

## Decision

`full-stop` and `full-send` also take a PR the user names. No separate skill watches existing PRs.
Naming a PR and asking to fix it, get it ready or full send it permits pushes to that PR, which
`implement` alone never makes ([ADR 0022](./0022-publish-verified-changes.md)). A request only to
watch a PR permits no write. Both skills share one monitoring playbook
([ADR 0026](./0026-share-common-procedures.md)).

`pr-feedback` also takes an existing PR, but stops elsewhere: after one pass over the feedback that
is there, without waiting for CI or new comments.

## Consequences

"Full stop. Fix login" runs `implement` and then monitors its PR. "Full stop on #42" monitors and
repairs #42. "Watch CI on #42" reports its state and makes no write. "Address the comments on #42"
runs `pr-feedback`.

## Alternatives considered

A `babysit` skill for existing PRs would split one stopping point across two skills
([ADR 0024](./0024-group-work-by-stopping-point.md)) and keep shared steps under one skill
([ADR 0055](./0055-organize-guidance-by-role.md)). Letting `full-send` run `full-stop` whole would
keep "never merge" in effect during a merge. Revisit a separate skill only if live trials show
agents miss `full-stop` for "Watch CI on #42 and fix failures".
