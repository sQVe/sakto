# ADR 0081: Describe the change, not the work, in a PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Agent PR bodies retold the session: review rounds, helpers, decisions and file lists. Their lists of
unverified items filled up with checks the agent skipped, and their draft notes outlived the draft.

## Decision

A PR body describes the change at its head. The agent's report to the user covers the work. A gap is
checked, keeps the PR in draft and is named in the report, or becomes one risk paragraph. The body
lists no blockers and no unverified items. A small diagram may explain a changed flow or structure,
but it never counts as proof.

## Consequences

Reviewers read a short body that is ready to merge as written. A reviewer of a draft learns what
blocks it from the agent's report, not the PR.

## Alternatives considered

A capped list of unverified items still invites listing instead of checking. A draft line in the
body goes stale when someone marks the PR ready by hand.
