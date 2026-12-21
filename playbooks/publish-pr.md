# Publish a pull request

Publish only the task's changes, on a new branch, against the intended base. Stop before pushing if
the scope or base is unclear or a decision about user-visible behavior is open. If the work builds
on another open PR, also follow [stack a pull request](stack-pr.md). Use the status the calling
skill chose. Keep blockers out of the body. A draft status signals them, and your report names each
one and what clears it.

## Write the title and body

Name the outcome in the title, following the project's convention, such as Conventional Commits.

Describe the change at the head as it differs from the base, never how the work went. Leave out
attempts, review rounds, findings, agents, models, decision dates, local paths and secrets. Add no
attribution for agents or tools to the title, body or commit messages, such as a "Generated with"
footer or a co-author trailer, even when your tools add one by default. Your report to the user
carries the work.

Open with a bold lead of one or two sentences that a reader can stop after. A feature says what the
user gets. A fix gives the symptom, then the cause. A refactoring says that behavior stays the same
and what became easier. Keep code names out of the lead.

- Instead of "Added status to the allowlist in notes.ts."
- Write "Exports filtered to open notes no longer include closed notes. The status filter was
  dropped before the export request."

Use the project's PR template when it has one, with the lead first in its summary. Otherwise use
this shape and leave out empty parts:

```markdown
**<Outcome in one or two sentences.>**

<Why: the cause or constraint the diff cannot show. No file list.>

**Proof** on <head commit>:

- <check or scenario>: <what it showed>

**Risk:** <how changed behavior could fail, and when.>

Fixes <id>. Part of <id>.
```

List under Proof only runs on the head commit, never runs on the base or an earlier commit. Write
the commit hash bare so the host links it. Take ticket IDs from the request, the branch name or the
commits. Write `Fixes <id>` for a ticket this PR completes and `Part of <id>` for the rest. A bare
ID or a label such as `Ticket:` does not link the ticket. Keep the body to about 200 words, and put
long required output in a collapsed `<details>` block.

Write the Risk paragraph only when changed behavior could plausibly fail in a way that affects the
reviewer's decision. Name what prevents it, if anything does. A check that could not run is a
blocker, not a risk: the draft status and your report carry it. Leave out every other gap, and never
write a "Not verified" section.

## Publish and confirm

Force-push only with `--force-with-lease`. Read the PR back and confirm its base, head, status,
title and body. If publication fails or a value differs, report what reached the host and what
remains uncertain. Otherwise report the link, the status, every gap and how you handled it. Stop
without monitoring or merging.
