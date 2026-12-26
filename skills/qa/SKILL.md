---
name: qa
description: >-
  Use when the user asks for QA or to try out an app's screens as a user would, such as "QA this".
  Report the faults and surprises found and stop, without fixing them. Checking one named outcome,
  such as "Verify login", goes to investigate. Reading a diff for defects goes to review.
---

# QA

If the user also asks for a change to the project or PR, such as a fix or a comment, return the
whole request to the caller before starting. Also return it if:

- this conversation made the change and has opened no PR for it, unless the user wants only a
  report. That work is still being built, so the caller continues it with `implement` and fixes the
  faults too. Work the user kept local stays local.
- nothing about the target shows on a screen.

That ends only this skill: then carry out the whole request without it. Load `implement` before you
test if the request includes a fix. Still leave the test of a screen to a separate agent, as
[Test a screen change as a user](../../playbooks/test-as-user.md) describes, before you fix or post
anything.

Otherwise find the target. If the user names none, test the current branch, including uncommitted
changes. Read what the change should do from the request, commits and PR. If nothing changed and the
user named nothing, ask what to test. Test another branch or a PR in a separate copy, without
checking it out.

If another agent started you to test, follow the test steps in
[Test a screen change as a user](../../playbooks/test-as-user.md) yourself. Otherwise have a
separate agent do it, as that playbook describes.

Check each fault yourself. Return the faults, each with its steps, what was expected, what was seen
and a severity, then every surprise, any fault you rejected and why, what was not tried and who
tested. Show the pictures that matter. Then stop.
