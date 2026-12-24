---
name: investigate
description: >-
  Use when the user asks why something fails, why code or a decision is the way it is, or wants to
  verify that something works. Report findings and evidence without changing the repository or real
  user data.
---

# Investigate

If the user asks you to change the repository or user data, return the request to the caller before
starting.

Keep the repository and real user data unchanged. Follow [verification](../../playbooks/verify.md)
for every check, including setup and cleanup.

- Run steps that write files, including builds, in an independent disposable copy outside the
  repository. Do not create a linked worktree or share Git metadata with the repository. Include
  relevant uncommitted changes when checking work in progress. If you cannot make the copy, skip the
  step and report the gap.
- Save evidence outside both the repository and the copy.

Choose the outcome the user asked for.

- "Why does login fail?" Follow [diagnosis](../../playbooks/diagnose.md).
- "Why do we use Effect here?" Answer from the record: the commits, and the pull request discussions
  behind them, that introduced it and each later change. If they give no reason, read the tickets
  they link, or name the ones you cannot read. Cite what the authors wrote, mark your own inferences
  and say what the record does not answer. Run no verification.
- "Verify login." Stop at the verification verdict unless the user also asked why.

Return the findings to the caller. Do not fix, publish or start another workflow.
