---
name: huddle
description: >-
  Use when the user asks for a huddle or a second opinion on a design, plan or question. Report
  where other agents agree and differ, changing nothing. Not for code review.
---

# Huddle

If the request asks for code or PR review, or also asks for a change, return the whole request to
the caller before starting. If the question is missing, ask for it and stop.

Otherwise follow the [huddle playbook](../../playbooks/huddle.md). Keep the project, its history and
any remote unchanged, and keep helpers read-only. Return the report to the caller and stop.
