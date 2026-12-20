# Publish a pull request

Publish only the task's changes, on a new branch, against the intended base. Stop before pushing if
the scope or base is unclear or a decision about user-visible behavior is open. If the head changes
after a check or review, renew it.

Use the status the user names. Otherwise open a draft while a required outcome, check or review is
incomplete or a defect remains. Keep blockers out of the body. The draft status signals them, and
your report names each one and what clears it.

## Write the title and body

Name the outcome in the title, following the project's convention, such as Conventional Commits.

Describe the change at the head as it differs from the base, never how the work went. Leave out
attempts, review rounds, findings, agents, models, decision dates, local paths and secrets. Your
report to the user carries the work.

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

Fixes <id>. References <id>.
```

Write the commit hash bare so the host links it. Use `Fixes` only for a ticket this PR completes and
`References` for the rest. Keep the body to about 200 words, and put long required output in a
collapsed `<details>` block.

Check a gap instead of writing it down when you can. Write the Risk paragraph only when changed
behavior could plausibly fail in a way that affects the reviewer's decision. Name what prevents it,
if anything does. Leave out every other gap, and never write a "Not verified" section.

## Publish and confirm

Never force-push. Read the PR back and confirm its base, head, status, title and body. If
publication fails or a value differs, report what reached the host and what remains uncertain.
Otherwise report the link, the status, every gap and how you handled it. Stop without monitoring or
merging.
