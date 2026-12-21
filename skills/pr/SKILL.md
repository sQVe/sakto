---
name: pr
description: >-
  Use when the user asks to open a pull request for work already on the branch. Write its title and
  body and stop once it is open, without changing code, reviewing, monitoring or merging.
---

# Pull request

If the request also asks for a change to the project, return the whole request to the caller before
starting. If it also asks for a review, monitoring or a merge, open the PR and stop. Say that you
never review, watch or merge a PR, so those stay with the user, whatever the state of CI. Answer a
question about PRs without writing.

List every open PR, not only this branch's, and check whether one already carries this work, such as
a PR whose head holds the same commits. If one does, return its link and stop. If there is nothing
to publish, say so and stop.

Commit uncommitted changes that belong with the branch's work, such as a test for its change, and
leave unrelated files alone. Run no checks or reviews. Take proof only from checks that this
conversation shows ran on the head. Open the PR ready unless the user asks for a draft.

Follow [publish a pull request](../../playbooks/publish-pr.md) to write and open the PR. Return the
result to the caller and stop.
