# ADR 0024: Group work by stopping point

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Bug fixes, features and refactorings take different paths to the same outcome.

## Decision

Give each skill one stopping point. `getme` reflects the user's intent from the conversation alone
and returns control before work starts. `brainstorm` stops at a saved design the user agreed to,
without changing the project. `tickets` stops once the requested tickets are in Linear, whether one
ticket or a design split into slices. `investigate` reports why something fails, why it is the way
it is or whether it works, without changing the repository or real user data. It can use
[isolated test data](./0049-isolate-verification-data.md). `implement` hands off
[a PR with its verification status](./0022-publish-verified-changes.md). `pr` stops once it opens a
PR for work that already exists. `review` stops once it reports the defects in a change, without
fixing them or posting to the PR. `judo` stops once it reports what could be simpler. `pr-feedback`
stops after one pass over a PR's feedback, once each comment is fixed, declined or returned to the
user. `pr-update` stops once it has brought the named PR up to date, without reading CI. `full-stop`
hands off a PR ready for the user to merge, and `full-send` stops at a confirmed merge
([ADR 0027](./0027-separate-delivery-permissions.md)).

`pr` makes one kind of code edit: it removes unnecessary comments the work added. Tying this to
opening a PR means the user never has to ask for it, also in projects without a comment rule.

## Consequences

"Verify login" uses `investigate` and ends with evidence or a gap. "Fix login", "Add CSV export", a
refactoring and a docs, chore or config change use `implement`, so each reaches a PR the same way.
Test-first work is a step in its feature and bug playbooks, not a separate skill. Verification setup
and improvements are planned for later.

`pr` reruns the checks it cites after removing a comment, because its proof must come from the head
commit.

## Alternatives considered

A separate skill for pruning comments would depend on someone remembering to run it.

A separate skill for every kind of change would repeat the same delivery decisions.

A separate skill for the reason behind a choice would compete with `investigate` for every "why"
question. A skill for "How does the export work?" would add nothing, because agents already answer
that well from the code.
