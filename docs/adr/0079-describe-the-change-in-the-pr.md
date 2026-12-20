# ADR 0079: Describe the change, not the work, in a PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Agent PR bodies retold the session: review rounds, helpers, decisions and file lists. Their lists of
unverified items filled up with checks the agent skipped.

## Decision

A PR body describes the change at its head. The agent's report to the user covers the work. A gap is
checked, blocks the PR on one draft line, or becomes one risk paragraph. No section lists unverified
items.

## Consequences

Reviewers read a short body. Gaps the agent left out appear only in its report.

## Alternatives considered

A capped list of unverified items still invites listing instead of checking. Leaving out every gap
hides real risks from reviewers.
