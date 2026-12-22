# Publish a pull request

Publish only the task's changes, on a new branch, against the intended base. Stop before pushing if
the scope or base is unclear or a decision about user-visible behavior is open. If the work builds
on another open PR, also [stack it](stack-pr.md). Use the status the calling skill chose.

## Title and body

Name the outcome in the title, following the project's convention.

Describe the change at the head, never how the work went. Leave out attempts, review rounds,
findings, agents, models, decision dates, local paths and secrets. Never credit agents or tools in
the PR or commits, such as a "Generated with" footer or a co-author trailer, even when a tool adds
it.

Open with a bold lead of one or two sentences. A feature says what the user gets. A fix gives the
symptom, then the cause. A refactoring says behavior stays the same and what became easier. Keep
code names out of the lead.

Show the change right under the lead:

- A changed screen: a `| Before (<commit>) | After (<commit>) |` table of captures, the after from
  the head. Recordings need their own paragraph.
- Changed output: a `diff` block of output a run showed.
- A changed flow or structure: a `mermaid` diagram of at most eight boxes, never Proof.

Small internal fixes need none. Upload captures with `--attach` on `gh pr create` or `gh pr edit`,
which replaces each local path. Show only made-up data and never commit them.

Use any project PR template, with the lead first in its summary, otherwise this shape without empty
parts:

```markdown
**<Outcome.>**

<Why: the cause or constraint the diff cannot show. No file list.>

**Proof** on <head commit>:

- <check or scenario>: <what it showed>

**Risk:** <how changed behavior could fail.>

Fixes <id>. Part of <id>.
```

List under Proof only runs of the code at the head commit, such as a comparison with the base, never
a run of older code alone. Write the commit hash bare. Take ticket IDs from the request, branch name
or commits. Write `Fixes <id>` for a ticket this PR completes and `Part of <id>` for the rest, never
a bare ID. Keep the body near 200 words, with long output in a `<details>` block.

Copy shown output from a run that happened. In the body and your report, claim only checks that ran,
including any from before the change.

Write Risk only when changed behavior could plausibly fail in a way that affects the reviewer's
decision. Leave out any failure that only a check you could not run would catch. Report it and any
other blocker with what clears them, never in the body. Never list other gaps or write a "Not
verified" section.

## Publish

First reread the title and body. Cut what tells how the work went or names a check that never ran on
the head. Force-push only with `--force-with-lease`. Read the PR back and confirm its base, head,
status, title and body. If publication fails or a value differs, report what reached the host and
what remains uncertain. If an upload fails, publish without local paths or a lone before picture,
and report it. Otherwise report the link, status, each gap and its handling. Stop without monitoring
or merging.
