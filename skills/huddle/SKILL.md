---
name: huddle
description: >-
  Use when the user asks for a huddle or a second opinion on a design, plan or question. Report
  where other agents agree and differ, changing nothing. If asked to huddle on code or a PR, return
  the request to the caller before any lookup.
---

# Huddle

If the request asks for code or PR review, or also asks for a change, return the whole request to
the caller before any lookup, read or helper. Don't open the code or PR first. If the question is
missing, ask for it and stop.

Otherwise follow the [huddle playbook](../../playbooks/huddle.md). Write nothing, not even scratch
files, and keep helpers read-only. Return the report to the caller and stop.
