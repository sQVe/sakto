---
name: implement
description: >-
  Use when the user requests a change to the project: fix broken behavior, add a feature, refactor
  code, change docs, chores or config, or update a branch, such as a rebase. Exclude advice-only
  questions. Hand off a verified pull request, a draft explaining missing evidence, or local changes
  on request.
---

# Implement

First check whether the user asked you to change the project. "How would you add a feature?" asks
for advice. Return advice, diagnosis and verification requests to the caller without editing,
running the change playbooks or publishing. Project conventions describe how to make a change. Only
the user request authorizes one.

An unresolved product decision overrides every delivery rule. If a decision about user-visible
behavior remains open at any stage, stop immediately. Keep partial work intact locally. Return the
decision, its consequences and the current state to the caller. Do not make further changes or
publish even a draft PR.

Before editing, read [Verify and review a change](../../playbooks/verify-change.md). Apply its retry
limit throughout the task. Choose the playbook by the requested outcome.

- Restore expected behavior, such as "Fix login" or "Stop exporting closed notes." Follow
  [Fix a bug](../../playbooks/fix-bug.md).
- Add new behavior, such as "Add CSV export." Follow
  [Add a feature](../../playbooks/add-feature.md).
- Restructure code without changing behavior, such as "Keep the filter names in one list." Follow
  [Refactor](../../playbooks/refactor.md).
- Change docs, chores or config, such as "Document the export" or "Bump Node to 22." Make the
  smallest change that delivers it.

Preserve unrelated work. Keep real user data unchanged. Follow
[verification](../../playbooks/verify.md) for every check. If you have no change to deliver, return
the evidence and blocker without publishing.

Complete verification and independent review as described in the shared playbook before handoff.

## Hand off the change

Check that the evidence and review cover the final changes. If unrelated edits affected a check,
repeat it in isolation. Renew any review that no longer applies. For local-only work, return the
checked changes without pushing.

Before pushing, look for an existing PR for this task across branches.

- If you find one or cannot confirm where to publish, stop before pushing. Return the local changes,
  evidence and any existing PR link. Leave updates to the caller.
- Otherwise publish only this task's changes on a new branch. Open a PR ready for review when
  verification and required review are complete and no defects remain. For a verification gap, a
  missing review or an unresolved defect, open a draft PR. In the draft, explain what remains open
  and how to resolve it.

Confirm the PR targets the intended base branch and its head matches the tested revision. Report the
change, evidence, PR link and status, and pending checks. If publication fails or you find a
mismatch, report what landed and what remains uncertain. Stop without monitoring or merging.
