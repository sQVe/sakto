# Does the task still need work?

Separate what the user wanted from what went wrong. Trace that example through each revision.

1. Check the checkout, branch, revision and uncommitted changes. Read the relevant working files
   before remote lookups. Keep the local finding even if the remote is unavailable.
2. If the checkout belongs to another project, flag the mismatch and skip its files. Explicitly
   target the task repository from the thread for every remote read. If unclear, ask and stop.
3. Check the live default branch tip and read its files. Cached refs and old check results alone
   cannot establish current behavior. A defect confined to an older checkout needs no new fix.
4. Find related PRs across branches. Read each proposed replacement's files at its head. Report each
   PR's target, head revision and state separately from checks and reviews.

Judge the goal against the default branch. A closed PR can leave the defect intact. An open fix can
make duplicate work unnecessary. If evidence conflicts or runs out, state what remains unknown and
suggest the smallest check that would settle it.
