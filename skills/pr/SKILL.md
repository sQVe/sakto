---
name: pr
description: >-
  Use when the user asks to open a pull request for work already on the branch, or to update or mark
  ready their own PR or one they name. Stop at publication without changing code, monitoring or
  merging.
---

# Pull request

If the request also asks for a change to the project, a diagnosis, monitoring or a merge, return the
whole request to the caller before starting. Answer a question about PRs without writing.

Find the open PR for this branch, or the one the user names. Update a PR only when the user wrote it
or named it. Otherwise stop before writing and return its link. If there is nothing to publish and
no update to make, say so and stop.

Follow [verify and review a change](../../playbooks/verify-change.md) for the work you publish, but
change no project files. Reuse evidence and review that cover the exact head. A failing check, an
incomplete review or a defect makes the PR a draft. Use the status the user names. If they ask for
ready while a blocker remains, return the blocker and ask before you mark the PR ready.

Follow [publish a pull request](../../playbooks/publish-pr.md). Return the result to the caller and
stop.
