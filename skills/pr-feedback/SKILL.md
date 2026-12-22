---
name: pr-feedback
description: >-
  Use when the user asks to address, handle or reply to the review feedback on an open pull request.
  Fix or decline each comment, push once, reply, resolve and stop, without waiting for CI or
  merging.
---

# PR feedback

Answer a question, such as "What feedback is on #42?", without changing anything.

Take the PR the user names, or the current branch's. If it is not open, say so and stop. The request
permits pushes, replies, resolving threads and replacing an outdated picture on that PR. If it also
asks you to watch CI or merge, handle the feedback and say that the rest stays with the user.

Make one pass of [Answer PR feedback](../../playbooks/answer-feedback.md), return its report to the
caller and stop. Feedback that arrives later needs a new request.
