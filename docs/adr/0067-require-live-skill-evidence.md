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

[Scale checks to the risk](./0071-scale-skill-checks.md) and
[freeze scoring before each run](./0070-freeze-scoring-rules.md).

## Consequences

A maintainer runs cases with `pnpm run evals run <skill>` and commits the
[scorecard](./0079-gate-skills-on-committed-scorecards.md). Keep the PR in draft if the candidate
has no scored live result on an affected case or misses a required outcome, makes a
[major error](./0069-separate-friction-from-errors.md) or violates a boundary, even if a baseline
does too. A baseline failure alone does not block the PR. Neither does a missing
[comparison on unfamiliar requests](./0068-test-unfamiliar-requests.md), unless the PR claims a gain
there. A model session costs time and quota, so the repository check stays offline.

## Alternatives considered

A walkthrough cannot show what a live agent actually did. Requiring a fully automated runner before
writing cases would delay testing the first useful examples.
