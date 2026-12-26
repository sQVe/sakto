---
name: review
description: >-
  Use when the user asks for a review of a branch, PR, commit or local changes. Report the defects
  found and stop, without fixing them or posting to the PR.
---

# Review

If the user also asks for any change to the project or PR, such as a fix, a comment, an approval or
a merge, return the whole request to the caller before starting. That ends only this skill: then
carry out the whole request without it, still leaving the review to a separate agent picked and
briefed as below.

Otherwise find the target. If the user names none, review the current branch against its base,
including uncommitted changes. If nothing changed, say so and stop. Read a PR or another branch
without checking it out or creating a local branch.

If another agent started you to review this change, follow the
[review playbook](../../playbooks/find-defects.md) yourself. Otherwise start one separate agent
without this conversation: the agent the user names, else what their settings name, else a model
made by another company where the harness offers one (not another size or tier of your own, or
another account for the same models). If none is named and no other company's model is offered or
can start, use a fresh agent on your own model and say in your reply that no model from another
company was available (with the error if one failed to start). Give it the playbook, target, base
and intended behavior, and leave out your own view of the change. Tell it to do the review itself,
start no other agent, and never write to the project or run Git commands that change it, such as
`git stash` or `git checkout`. If you cannot start one that way, follow the playbook yourself and
say that the review is not independent.

Check each finding against the code. Return the findings, any you rejected and why, what was
reviewed, the gaps and who reviewed it. Then stop.
