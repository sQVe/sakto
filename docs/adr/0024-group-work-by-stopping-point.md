# ADR 0024: Group work by stopping point

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Bug fixes, features and refactorings take different paths to the same outcome.

## Decision

Give each skill one stopping point. `getme` reflects the user's intent from the conversation alone
and returns control before work starts. `investigate` reports findings without changing the
repository or real user data. It can use [isolated test data](./0049-isolate-verification-data.md).
`implement` hands off [a PR with its verification status](./0022-publish-verified-changes.md).

## Consequences

"Verify login" uses `investigate` and ends with evidence or a gap. "Fix login" and "Add CSV export"
use `implement`. Verification setup and improvements are planned for later.

A review returns findings and gaps without changing the project or posting on the PR.

## Alternatives considered

A separate skill for every kind of change would repeat the same delivery decisions.
