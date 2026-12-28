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

[Request an independent review](../../playbooks/independent-review.md). Then
[assess the findings and repair](../../playbooks/review-and-repair.md#assess-findings) on the
reviewed revision. If the user asks for a report only or says to leave code unchanged, assess
without repairing and run checks that write files in a disposable copy. Preserve unrelated work.
Report any blocker that prevents a safe repair.

Leave repairs uncommitted unless the request also authorizes delivery. Carry out other requested
actions, such as posting a comment, even when skipping repairs. With PR feedback, include review
repairs in the same pass before pushing. A request for simplification suggestions alone leaves those
suggestions advisory.

Include the review in the final reply even when another skill runs last. Give the scope, who
reviewed it and any fallback, gaps, fixes and verification. Explain each rejected finding and the
remaining risk of each valid finding left in place.
