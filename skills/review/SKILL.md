---
name: review
description: >-
  Use when the user asks for a review of a branch, PR, commit or local changes. Report the defects
  found and stop, without fixing them or posting to the PR.
---

# Review

If the user also asks for any change to the project or PR, such as a fix, a comment, an approval or
a merge, return the whole request to the caller before starting. That ends only this skill: then
carry out the whole request without it.

Otherwise follow the [review playbook](../../playbooks/find-defects.md). If the user names no
target, review the current branch against its base, including uncommitted changes. Read a PR or
another branch without checking it out or creating a local branch. Return the findings to the caller
and stop.
