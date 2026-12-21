---
name: huddle
description: >-
  Use when the user asks for a huddle or a second opinion on a design, plan or question. Report
  where other agents agree and differ, changing nothing. Not for code review. A design question
  about project code is in scope. A request about a PR or diff goes back to the caller before any
  lookup.
---

# Huddle

If the request asks for code review, is about a PR or diff, or also asks for a change, return the
whole request to the caller before any lookup, read or helper. Don't open the PR or diff first. An
answer given in place of a huddle must say that no huddle ran. A question about how project code
should be designed is in scope. If the question is missing, ask for it and stop.

Otherwise follow the [huddle playbook](../../playbooks/huddle.md). Write nothing, not even scratch
files, and keep helpers read-only. Return the report to the caller and stop.
