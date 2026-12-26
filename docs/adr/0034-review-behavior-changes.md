# ADR 0034: Review changes that can affect behavior

**Date**: 2026-12-17\
**Status**: Accepted

## Context

The author can overlook the same failure in both the implementation and its tests. A fresh subagent
running the same model family can share the same blind spots when another model family is available.

## Decision

Review the finished diff once. Skip independent review only if the entire diff is ordinary prose,
formatting or purely cosmetic styling. For styling, show visual evidence that affected controls
remain visible and usable.

Start the independent reviewer without the current conversation: the agent the user names, else what
their settings name ([ADR 0052](./0052-personal-preferences.md)), else a model family other than the
lead's where the harness offers one ([ADR 0006](./0006-harness-neutral-skills.md)). If the harness
offers only the lead's own model family, run a fresh agent on that family and say so in the reply
without keeping a PR in draft. Report who reviewed the change in the reply, never in a PR body.

Also review instructions that agents follow and refactorings of shared code. When in doubt, review.

## Consequences

The same rule applies to `review`, `implement`, `pr-update`, `full-stop` and `full-send`, including
reviews of external PRs (commits carry no model credits, so naming a model overrides the default
when needed). Project requirements still apply.

## Alternatives considered

A line limit could exempt a one-line change to an authorization check. Requiring another model
family only when the current session edited the code would miss fresh review sessions started on the
same default model, and treating a same-family review as a draft blocker would stall single-provider
setups.
