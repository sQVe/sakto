# ADR 0079: Describe the change, not the work, in a PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Agent PR bodies told the story of the session: review rounds, fixed findings, helper names, when the
owner decided something and which files changed. They ran from 200 to almost 1,000 words. Three PRs
kept their "why draft" text after they were marked ready. Lists of what was not verified filled up
with checks the agent chose not to run, defects that predated the change and follow-ups.

## Decision

A PR body describes the change at its head commit as it differs from the base. The agent's report to
the user carries how the work went.

Each gap goes to one place. The agent checks it when it can, and the result becomes proof. A blocker
makes the PR a draft and goes on one `**Draft:**` line under the lead, removed before the PR is
marked ready. A plausible failure of changed behavior that affects the reviewer's decision gets one
`**Risk:**` paragraph. Everything else stays out of the body, and no section lists unverified items.

A CI job fails when a PR that is not a draft still has a line that starts with `**Draft:**`.

## Consequences

Reviewers read a short body about the change. Someone who reads only the PR does not see the review
rounds or the gaps the agent left out. The agent's report lists every gap and how it was handled.
Skill PRs keep the per-case results the development guide requires in a collapsed block.

## Alternatives considered

A capped list of unverified items limits the length but still invites agents to list work instead of
doing it. Leaving every gap out of the body hides a real risk from reviewers who never see the
report, and conflicts with naming missing evidence in a draft
([ADR 0022](./0022-publish-verified-changes.md)).
