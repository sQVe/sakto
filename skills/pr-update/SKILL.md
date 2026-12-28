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
   lacks.
2. Unless the request is only approval or a correction to text or pictures,
   [rebase and push](../../playbooks/rebase-pull-request.md). Stop if that fails.
3. [Refresh the title, body and pictures](../../playbooks/refresh-pull-request.md).
4. **Report** the new base, resolved conflicts, checks, any review, changed text and pictures, and
   why you removed any. After a push, look up the open PRs based on this branch and name any that
   need the same. Otherwise leave them out.
