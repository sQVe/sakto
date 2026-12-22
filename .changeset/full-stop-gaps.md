---
sakto: patch
---

Full stop now resolves a merge conflict once with `pr-update`, and fixes a failing check that the PR
set out to fix even when the base branch fails it too. It returns `blocked` when something other
than a check, approval or decision stops the merge, such as a branch behind its base. Its 2-hour
limit covers the whole run.
