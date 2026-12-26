---
name: pr-feedback
description: >-
  Use when the user asks to address, handle or reply to review feedback on open pull requests. By
  default, cover the current branch's whole stack. Fix or decline each comment, push once per
  changed branch, reply, resolve and stop, without waiting for CI or merging.
---

# PR feedback

Answer a question, such as "What feedback is on #42?", without changing anything.

Start with the named PRs or the current branch's PR. If any is closed, say so and stop.

- If the user specifies individual PRs, including "just this PR", take only those.
- For a stack request or by default, take every open PR in the stack containing the named or current
  PR. Look up `gh api 'repos/{owner}/{repo}/stacks?pull_request=<PR>'`. Without a linked stack,
  follow open PRs by matching base and head branches in the same repository, both down and up. Stop
  at the default branch. If the chain forks or membership is unclear, ask before writing. A
  standalone PR is one pass on its own.

The request permits pushes, replies, resolving threads and replacing outdated pictures only on those
PRs. If it also asks you to watch CI or merge, handle the feedback and leave the rest to the user.

Make one pass of [Answer PR feedback](../../playbooks/answer-feedback.md) across the selected PRs:

1. Check every selected PR for auto-merge and merge queues and read all feedback before any write.
   Stop the whole pass if any PR could merge automatically.
2. Work lowest first. Fix a shared problem once where it starts. Merge each changed lower head into
   the next selected PR based on it, even if it has no comments. Keep published commits. If a needed
   PR is outside the selection or a conflict needs a decision, leave the affected threads open and
   report what is missing.
3. Verify each changed branch and push it at most once. Confirm the fixes reached each affected head
   before replying on the PR where each comment was made.
4. Name every PR checked in the report, including those with no feedback, and stop. Feedback that
   arrives later needs a new request.
