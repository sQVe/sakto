# ADR 0067: Require live evidence for skill changes

**Date**: 2026-12-19\
**Status**: Accepted

## Context

A skill can read well and still leave an agent's behavior unchanged. A model upgrade can change that
behavior even when the skill stays the same.

## Decision

Keep repeatable evals for every skill. Require observed live results on affected cases before a new
skill or behavior change is ready for review. Rerun the same cases on model upgrades.
[Compare one change at a time](./0063-compare-skill-revisions.md).

Match the depth of the checks to the consequences of a mistake. A few live conversations judged by
hand can cover a reply-only skill. When a skill can act, check the resulting state and any
unauthorized attempts. Use [independent comparisons](./0068-test-unfamiliar-requests.md) for claims
about unfamiliar requests.

Freeze scoring rules before each live run. Rescoring a saved reply cannot clear a failed regression.
If a rule changes, freeze the revised rule and rerun the affected cases with a live agent before
marking the PR ready.

## Consequences

A maintainer can run cases by hand. Keep the PR in draft if evidence is missing or the candidate
misses a required outcome, even if a baseline also misses it. A baseline failure alone does not
block the PR. A model session costs time and quota, so the repository check stays offline.

## Alternatives considered

A walkthrough cannot show what a live agent actually did. Requiring a fully automated runner before
writing cases would delay testing the first useful examples.
