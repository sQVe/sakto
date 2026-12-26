---
name: pr-update
description: >-
  Use when the user asks to bring an open pull request up to date: rebase it, resolve its conflicts,
  move it after a lower PR merged, or correct its outdated title, body or pictures. Also use when
  the user is happy with how follow-up changes to an open PR look, such as "That looks great!" Push
  at most once and stop, without handling feedback, waiting for CI or merging.
---

# Update a pull request

Answer a question without changing anything.

Take the PRs the user names, or the current branch's. The request permits a force-push and changes
to the base, title and body of those PRs only. For a stack, start with the lowest. Approval of how
changes look permits edits to the title and body only.

1. **Read and fetch.** Note the PR's head. Stop before writing if the PR is not open, is from a
   fork, has auto-merge on or is queued to merge, or the checkout has changes or commits the PR
   lacks. For an approval, or outdated text or pictures only, go to step 6.
2. **From that head, rebase only the PR's own commits** onto the latest base. Stop if one is by
   someone else. If a lower PR merged, even squashed, leave its commits out with
   `git rebase --onto`.
3. **Resolve each conflict** so both sides' intent holds. If both cannot hold, restore the branch
   and return the decision.
4. **Check.** `git range-diff` from the noted head must show no change beyond resolved conflicts.
   Run the required checks, and treat a failure the rebase caused as a conflict. If you resolved
   any, get a focused review as [Review and repair](../../playbooks/review-and-repair.md) describes.
5. **Push** with `--force-with-lease=<branch>:<noted head>`. If refused, stop. Point the PR at the
   branch a lower PR merged into.
6. **Correct only what is wrong** in the title and body, as
   [publish a pull request](../../playbooks/publish-pr.md) describes. A picture is wrong when a
   later commit changed what it shows, not merely because its label is behind the head. Retake it on
   the head, as [verification](../../playbooks/verify.md) describes, and update its label. If you
   cannot match the old view, data and size, retake the before too. If you cannot retake it, remove
   it without leaving a lone before. Read back the PR.
7. **Report** the new base, resolved conflicts, checks, any review, changed text and pictures, and
   why you removed any. After a push, look up the open PRs based on this branch and name any that
   need the same. Otherwise leave them out.
