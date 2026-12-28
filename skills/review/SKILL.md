---
name: review
description: >-
  Use when the user asks for a review of a branch, PR, commit or local changes. Fix valid,
  worthwhile findings locally unless the user explicitly asks for a report only.
---

# Review

If another agent started you as the reviewer, follow [Find defects](../../playbooks/find-defects.md)
yourself and return the findings without editing or delegating. The caller owns repairs.

Find the target. If the user names none, review the current branch against its base, including
uncommitted changes. If nothing changed, say so and skip the review. Inspect other branches and PRs
without switching branches.

Start one separate agent to [find defects](../../playbooks/find-defects.md) without this
conversation: the agent the user names, else what their settings name, else a model made by another
company where the harness offers one (not another size or tier of your own, or another account for
the same models). If none is named and no other company's model is offered or can start, use a fresh
agent on your own model and say in your reply that no model from another company was available (with
the error if one failed to start). Give it the playbook, target, base and intended behavior, and
leave out your own view of the change. Tell it to do the review itself, start no other agent, and
never write to the project or run Git commands that change it, such as `git stash` or
`git checkout`. Tell it to remove only the exact temporary paths it created, never a wildcard match.
If you cannot start one that way, follow the playbook yourself and say that the review is not
independent.

Check each finding against the code, then judge whether it is worth fixing under step 3 of
[Review and repair](../../playbooks/review-and-repair.md). If the user explicitly asks for a report
only or says to leave the code unchanged, skip repairs. Run checks that write files in a disposable
copy in that case.

Otherwise follow steps 4 and 5 to fix worthwhile findings on the reviewed revision. Preserve
unrelated work and verify each repair. If you cannot safely edit the target, report the blocker.
Leave repairs uncommitted unless the request also authorizes delivery. Carry out other requested
actions, such as posting a comment, even when skipping repairs. With PR feedback, include review
repairs in the same pass before pushing. A request for simplification suggestions alone leaves those
suggestions advisory.

Report what you reviewed, who reviewed it, gaps, fixes and verification. Explain each rejected
finding and the remaining risk of each valid finding left in place.
