# Does the old task still need work?

1. Recover the goal and the last agreed decision from the thread. Treat earlier status reports as
   history. If you cannot identify the task, ask for the missing reference and stop.
2. Check the project, working branch, revision and relevant uncommitted changes. If the checkout
   belongs to the task, read the relevant working files before contacting the remote. Identify what
   the local code does and whether it meets the goal. Keep that finding in the reply even when
   remote reads fail. If the checkout belongs to another task, say so and keep its work separate.
3. Read the current default branch and related PRs, including work on other branches. Compare the
   goal with the files on the default branch and any proposed replacement. Treat cached refs and
   older results as historical unless you can confirm they still apply. When revisions differ,
   identify the exact change in the relevant files and trace its effect on the original example at
   each revision. Base the recommendation on what the current default branch does. A failure
   confined to an older checkout needs no new fix.
4. For each relevant PR, report the target and head revision separately from checks and reviews. If
   checks are pending on a known head, name the revision, explain what it changes and say which
   results are pending. A closed PR can leave the problem intact. An open replacement can make
   duplicate work unnecessary. Even after a merge, check that the project still meets the goal.

When evidence conflicts or runs out, report what you could confirm and what remains unknown. If the
remote is unavailable, recommend checking both the live default branch and related PRs before
resuming work. Otherwise, suggest the smallest check that would settle the question. Do not start a
new investigation.
