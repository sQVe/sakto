# Publish a pull request

Publish only the task's changes. Stop before pushing if the scope or base is unclear or a decision
about user-visible behavior is open. If the head changes after a check or review, renew it.

Use the status the user names. Otherwise open a draft while a required outcome, check or review is
incomplete or a defect remains. Ask the user before you mark a PR ready over a blocker.

## Write the title and body

Name the outcome in the title, following the project's convention. Describe the change at the head
as it differs from the base, never how the work went: no attempts, review rounds, findings, agents,
models, decision dates, local paths or secrets. Your report to the user carries the work. Follow the
project's PR template when it has one. Otherwise use this shape and leave out empty parts:

```markdown
**<What changes and for whom, in one or two sentences.>**

**Draft:** <what blocks review>. <what clears it>.

<Why: what the diff cannot show. No file list.>

**Proof** on <head commit>:

- <check or scenario>: <what it showed>

**Risk:** <how changed behavior could fail, when, and what prevents it.>

Fixes <id>. References <id>.
```

Keep it to about 200 words, and put long required output in a collapsed `<details>` block.

Check a gap instead of writing it down when you can. Otherwise a blocker goes on the Draft line, and
a real risk or a blocker the user accepted goes in the Risk paragraph. Leave out everything else,
and never write a "Not verified" section.

## Publish and confirm

Never force-push. To update a PR, add commits and rewrite its title and body to match the new head.
Keep accurate text a person wrote. Remove the Draft line before the PR is ready.

Read the PR back and confirm its base, head, status, title and body. Report the link, the status,
every gap and how you handled it. Stop without monitoring or merging.
