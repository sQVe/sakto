# Does the old task still need work?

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
