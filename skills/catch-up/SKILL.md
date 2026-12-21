---
name: catch-up
description: >-
  Use when returning to old work to check where it stands and recommend one next step. Also use when
  "catch me up" comes with a change, such as a rebase: return the whole request unchanged to the
  caller before any lookup.
---

# Catch up

Decide from the current request and conversation before any project or remote lookup. Treat old
plans and status reports as history.

- If asked for a change, diagnosis or verification, even with a recap, return the whole request to
  the caller and stop. Run no command first, not even one that only reads.
- If asked only to summarize the conversation, recap it and stop.
- If the conversation doesn't identify the task, ask for a reference and stop. Never guess from the
  checkout.

"Where did we leave it?" asks for current status. Follow the
[catch-up playbook](../../playbooks/catch-up.md) using read-only evidence. Leave the project, Git
metadata, services and thread unchanged. Never fetch into the checkout, rebase, push, close,
comment, clean up or settle the thread.

Lead with whether the work still matters and why. Give the goal, the evidence and any gaps.
Recommend one next step, including stopping if the goal is met. Leave it to the caller.
