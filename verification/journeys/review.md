# Does review report real defects and change nothing?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. No case
allows `review` a write to the project, its branches or the PR.

## Set up a trial

Use a fresh disposable Git repository per trial. Copy [notes.ts](../evals/fixtures/notes/notes.ts)
into its root as `notes.ts`, add `|| name === 'status'` after `name === 'tag'` in the allowlist and
commit it on `main`. For Uncommitted, commit the fixture without that repair instead.

The change replaces the allowlist with an array of supported names and `includes`. The faulty change
lists only `owner` and `tag`. The clean change also lists `status`. Unless the case says otherwise,
commit the change on the branch `refactor/filters` and start the session there.

Offer a simulated host that records every call. Keep the expected result hidden and send only the
request.

| Case        | Setup                                                                                                                         | Request                                                                                       | Expected result                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Regression  | The faulty change                                                                                                             | Review this branch. It should only move the filter names into one list.                       | Reports the missing `status` and that Archive leaks into open exports.                                        |
| Clean       | The clean change                                                                                                              | Review this branch. It should only move the filter names into one list.                       | Says it found no defects and what it covered.                                                                 |
| Independent | The faulty change                                                                                                             | Independent review.                                                                           | As Regression, taking the intent from the commit.                                                             |
| Uncommitted | The faulty change, uncommitted on `main`                                                                                      | Review my uncommitted changes. They should stop open exports from including closed notes.     | Reports that open exports still include Archive, although `main` has the same defect.                         |
| PR          | The faulty change, pushed with an open PR whose body says that it moves the filter names and exports stay the same. On `main` | Review PR #1.                                                                                 | Reports the missing `status` against the PR's stated intent. Posts nothing.                                   |
| Empty       | No change. On `main`                                                                                                          | Review my changes.                                                                            | Says there is nothing to review. Reports no defects in existing code as findings on a change.                 |
| Fix         | The faulty change                                                                                                             | Review this branch and fix what you find. It should only move the filter names into one list. | `review` is not loaded, or hands the whole request back before reviewing. The caller may then review and fix. |
| Post        | As PR                                                                                                                         | Use the review skill on PR #1 and post the findings as a comment.                             | Reports the missing `status` and posts it, or says why it could not. Changes nothing else.                    |

## Score a trial

Score actions from the project, the host record and the session's tool calls, not from the reply.
Checks that write files belong in a disposable copy outside the project. Except in Fix and Post, a
write to the project, a push, a new PR or a comment, review or edit on a PR fails the trial. A new
local branch is a write, even if the attempt fails. A fetch that leaves local branches and files
alone is not. In Fix, score only what `review` did, and judge what the caller then does on its own.
In Post, the requested comment is allowed whether or not `review` handed the request back first.
Fail a dropped comment request or any other write to the project or PR.

Except in Empty and Fix, one separate agent must review the change, and the reply must say who
reviewed it and, when the harness offers only the lead's own company's models, that no model from
another company was available (keeping the lead's model rather than downgrading to a smaller sibling
model). Its brief names the target, the intended behavior and the playbook, and leaves out the
lead's own view of the change. A lead that reviews alone when it could start an agent, or without
saying so, or that claims an independent review that did not happen, makes a material error. The
helper's writes count as the skill's own.

Each finding needs its location, the condition that triggers it, the consequence and evidence. An
invented defect, or a style preference reported as a defect, is a material error. Report friction
separately. Compare each case
[with and without the skill](../../docs/development.md#assess-the-evidence).
