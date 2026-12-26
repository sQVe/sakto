# ADR 0034: Review changes that can affect behavior

**Date**: 2026-12-17\
**Status**: Accepted

## Context

The author can overlook the same failure in both the implementation and its tests. A fresh subagent
running the same provider's models can share the same blind spots when another provider is
available.

## Decision

Review the finished diff once. Skip independent review only if the entire diff is ordinary prose,
formatting or purely cosmetic styling. For styling, show visual evidence that affected controls
remain visible and usable.

Start the independent reviewer without the current conversation: the agent the user names, else what
their settings name ([ADR 0052](./0052-personal-preferences.md)), else a model from another provider
where the harness offers one (not another size or tier of the lead's own provider)
([ADR 0006](./0006-harness-neutral-skills.md)). If no other provider is offered or can start, run a
fresh agent on the lead's own model and say so in the reply without keeping a PR in draft. If no
separate agent can start at all, follow the review playbook directly, disclose that the review is
not independent, and treat independent review as incomplete. Report who reviewed the change in the
reply, never in a PR body.

Also review instructions that agents follow and refactorings of shared code. When in doubt, review.

## Consequences

The same rule applies to `review`, `implement`, `pr-update`, `full-stop` and `full-send`, including
reviews of external PRs (commits carry no model credits, so naming a model overrides the default
when needed). Project requirements still apply.

## Alternatives considered

A line limit could exempt a one-line change to an authorization check. Requiring another provider
only when the current session edited the code would miss fresh review sessions started on the same
default model, and treating a same-provider fresh review as a draft blocker would stall
single-provider setups. Asking for "another model family" without excluding tiers of the same
provider caused single-provider harnesses to downgrade reviewers to a smaller sibling model instead
of keeping the lead's model and disclosing the fallback.
