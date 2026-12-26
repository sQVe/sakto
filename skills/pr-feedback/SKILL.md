---
name: pr-feedback
description: >-
  Use when the user asks to handle or reply to PR feedback. Cover the current stack by default. Fix
  or decline, reply and resolve in one pass, without waiting for CI or merging.
---

# PR feedback

Answer questions without changing anything.

Take only the PRs the user specifies, including "just this PR". By default or on a stack request,
take every open PR in the current or specified PR's GitHub stack. If none is linked, follow open PRs
both ways by matching head and base branches within the repository, stopping at the default branch.
Stop before writing if that chain forks, the scope is unclear or a requested PR is closed.

The request permits pushes, replies, resolving threads and replacing outdated pictures only on those
PRs. Leave CI monitoring and merging to the user.

Make one pass of [Answer PR feedback](../../playbooks/answer-feedback.md). Check merge safety and
read feedback across all selected PRs before writing. Work lowest first. For each selected PR, merge
in its base branch if you changed that branch during this pass, even if the PR has no comments. Push
at most once per branch. Report every PR checked and stop.
