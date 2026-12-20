---
name: pr
description: >-
  Use when the user asks to open a pull request for work already on the branch. Write its title and
  body and stop once it is open, without changing code, reviewing, monitoring or merging.
---

# Pull request

If the request also asks for a change to the project, a review, monitoring or a merge, return the
whole request to the caller before starting. Answer a question about PRs without writing.

If this work already has an open PR on any branch, return its link and stop. If there is nothing to
publish, say so and stop.

Commit the task's changes and leave unrelated files alone. Run no checks or reviews. Take proof only
from checks that this conversation shows ran on the head. Open the PR ready unless the user asks for
a draft.

Follow [publish a pull request](../../playbooks/publish-pr.md) to write and open the PR. Return the
result to the caller and stop.
