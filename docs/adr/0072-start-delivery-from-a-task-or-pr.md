# ADR 0072: Start delivery from a task or a named PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A user may ask for full stop or full send while describing a new task, or for a PR that already
exists. A separate skill for watching an existing PR would end at the same point as `full-stop`.

## Decision

`full-stop` and `full-send` each accept two starts. For a task, they run `implement` and continue
only when it reports a non-draft PR for this task, on the intended base, whose head matches the
revision it tested, with no publication failure or mismatch. For an existing PR, the user must name
it and ask to fix it, get it ready or full send it. That request permits pushes to the PR, which
`implement` alone never makes ([ADR 0022](./0022-publish-verified-changes.md)). Before any write to
the PR, confirm the repository, the number and that the PR is open and not a draft. Otherwise return
`blocked`. Both skills then follow one shared monitoring playbook
([ADR 0026](./0026-share-common-procedures.md)).

## Consequences

"Full stop on #42" monitors and repairs #42. "Watch CI on #42" reports its state and makes no write:
no push, rerun, reply or resolve. If `implement` finds an existing PR it will not update, opens a
draft, or reports a failed or mismatched publication, the skill returns that result without
monitoring. A PR that closes without merging or turns into a draft during monitoring returns
`blocked`.

## Alternatives considered

A `babysit` skill for existing PRs would split one stopping point across two skills
([ADR 0024](./0024-group-work-by-stopping-point.md)) and keep shared steps under one skill
([ADR 0055](./0055-organize-guidance-by-role.md)). Letting `full-send` run `full-stop` whole would
keep "never merge" in effect during a merge. Revisit a separate entry only if live trials show
agents miss `full-stop` for "Watch CI on #42 and fix failures".
