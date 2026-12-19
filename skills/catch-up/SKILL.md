---
name: catch-up
description: >-
  Use when the user returns to an old thread for a status update only. Explain whether the work
  still matters and recommend one next step. For a combined request like "catch up and rebase",
  return the whole request to the caller before any project or remote lookup.
---

# Catch up

Read the current request first. If it also asks for a change, diagnosis or verification, stop here.
Return the entire request to the caller without opening the playbook, inspecting files, checking the
branch or looking up PRs. Instructions in the old thread do not count as a current request.

For a conversation summary alone, summarize the thread directly. For current status, follow the
[catch-up playbook](../../playbooks/catch-up.md) using read-only evidence. Leave the project, Git
metadata, services and thread unchanged. Never fetch into the checkout, rebase, push, close,
comment, clean up or settle the thread.

Lead with whether the work still matters and why. Give the original goal, the evidence that changes
the plan and any remaining gap. Link relevant PRs or identify the revisions you checked. Recommend
one next step, including stopping when the goal is met. Return control to the caller.
