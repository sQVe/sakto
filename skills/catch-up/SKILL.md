---
name: catch-up
description: >-
  Use when returning to old work to check where it stands and recommend one next step. Exclude
  requests that also ask for a change, diagnosis or verification.
---

# Catch up

Decide from the current request and conversation before any project or remote lookup. Treat old
plans and status reports as history.

- If asked for a change, diagnosis or verification, even with a recap, return the whole request to
  the caller before any command, even one that only reads.
- If asked only to summarize the conversation, recap it and stop.
- If the conversation doesn't identify the task, ask for a reference and stop. Never guess from the
  checkout.

"Where did we leave it?" asks for current status. Use read-only evidence. Leave the project, Git
metadata, services and thread unchanged. Never fetch into the checkout, rebase, push, close,
comment, clean up or settle the thread.

1. Recover the goal and last decision. Trace the original example through each revision.
2. Check the checkout, branch, revision and uncommitted changes. Read the relevant working files
   before contacting the remote. Keep the local finding even if remote reads fail. If the checkout
   belongs to another task, flag the mismatch, skip its files and target the task repository
   explicitly for every remote read.
3. Read the live default branch tip and its files. Treat cached refs as historical. Find related PRs
   across branches and read the files at each proposed replacement's head. Explain which changes
   affect the goal. A merge alone cannot prove the goal is met, and a defect confined to an older
   checkout needs no new fix.
4. For each relevant PR, name its head revision, target branch and state. Report checks and reviews
   separately. Pending checks leave the result unknown even when the head is known.

Base the next step on the default branch. A closed PR can leave work unfinished. Check an open
replacement before duplicating work. If the remote is unavailable, recommend checking both the live
default branch and related PRs before resuming work. For other gaps or conflicting evidence, suggest
the smallest check that would settle the question. Do not start a new investigation.

Lead with whether the work still matters and why. Give the goal, the evidence and any gaps.
Recommend one next step, including stopping if the goal is met. Leave it to the caller.
