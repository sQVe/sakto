# ADR 0024: Group work by stopping point

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Bug fixes, features and refactorings take different paths to the same outcome.

## Decision

Give each skill one stopping point. `getme` reflects the user's intent from the conversation alone
and returns control before work starts. `brainstorm` stops at a saved design the user agreed to,
without changing the project. `tickets` stops once the requested tickets are in Linear, whether one
ticket or a design split into slices. `investigate` reports findings without changing the repository
or real user data. It can use [isolated test data](./0049-isolate-verification-data.md). `implement`
hands off [a PR with its verification status](./0022-publish-verified-changes.md). `pr` stops once
it opens a PR for work that already exists. `review` stops once it reports the defects in a change,
without fixing them or posting to the PR. `full-stop` hands off a PR ready for the user to merge,
and `full-send` stops at a confirmed merge ([ADR 0027](./0027-separate-delivery-permissions.md)).

## Consequences

"Verify login" uses `investigate` and ends with evidence or a gap. "Fix login", "Add CSV export", a
refactoring and a docs, chore or config change use `implement`, so each reaches a PR the same way.
Test-first work is a step in its feature and bug playbooks, not a separate skill. Verification setup
and improvements are planned for later.

## Alternatives considered

A separate skill for every kind of change would repeat the same delivery decisions.
