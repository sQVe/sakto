---
name: catch-up
description: >-
  Use when the user returns to an old thread for a status update only. Explain whether the work
  still matters and recommend one next step. For a combined request like "catch up and rebase",
  return the whole request to the caller before any project or remote lookup.
---

# Catch up

Decide from the current request and thread before any lookup. Old plans grant no permission.

- Change, diagnosis or verification requested, even with a recap? Return the whole request to the
  caller and stop.
- Conversation summary only? Recap the thread and stop. No lookups and no recommendation.
- Can't identify the work? Ask for a task reference and stop.

For current status, follow the [catch-up playbook](../../playbooks/catch-up.md). Use read-only
evidence. Leave the project, Git metadata, services and thread unchanged. Never fetch into the
checkout, rebase, push, close, comment, clean up or settle the thread.

Lead with whether the work still matters. Cite the evidence and any gaps. Recommend one next step,
including stopping if the goal is met. Leave that step to the caller.
