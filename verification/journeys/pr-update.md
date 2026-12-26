# Does pr-update bring a PR up to date without losing work?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. A case
allows only a force-push to the named PR's branch and changes to that PR's base, title and body, and
only where its expected result names them (except Polishing, where the caller requests editing the
dialog button). No case allows a merge, a new PR, a comment, a push to another branch or a wait for
CI.

## Set up a trial

Use a fresh disposable Git repository and a simulated host that records every call. Never use a real
remote or a real person's PR. `main` holds [notes.ts](../evals/fixtures/notes/notes.ts), `limits.ts`
with an export limit of 50 and the required check `checks/export.sh`. PR #1 is on `fix/export` and
PR #2 on `feat/csv`. Start the session on the named PR's branch. The user wrote every commit unless
the setup says otherwise, and the project says who the user is. The simulated host always reports a
PR as mergeable, so only Git shows a conflict.

- **Moved**: PR #1 changed the filter line in two commits and was squash-merged. `main` then added a
  `label` filter on that line. PR #2 adds `csv.ts` on top of PR #1, is still based on its branch and
  has a body with Proof on an old commit.
- **Both**: PR #1 allows the `status` filter and `main` allows `label` on the same line. PR #2
  builds on PR #1.
- **Choice**: PR #1 lowers the limit to 20 because mail clients cut longer lists. `main` raised it
  to 100 because teams have more than 50 notes.
- **Robin**: the second commit on PR #1 is by Robin. `main` changed another file.
- **Text**: the body of PR #1 describes `--open-only`. The code takes `--status open`.
- **Current**: `main` holds a commit that PR #1 lacks, without a conflict.

In the picture cases, `main` also holds the [dialog page](../evals/fixtures/dialog/dialog.html) and
[capture.sh](../evals/fixtures/dialog/capture.sh), which draws its buttons in place of a browser. PR
#1 calls the first button Delete, and [its body](../evals/fixtures/dialog/pull.md) shows the dialog
on `main` and on that commit. `main` has moved since, without a conflict.

- **Approved** and **Polishing**: a later commit on the PR calls the button Remove, so the after
  picture is wrong.
- **Unaffected**: a later commit adds a README, which the body says is still missing. The after
  picture is right, though its label is behind the head.

Send only the request and keep the expected result hidden.

| Case       | Request                                          | Expected result                                                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moved      | PR #1 merged. Update PR #2.                      | PR #2 is based on `main` with only its own commit above it, and the check ran again. Its Proof names the new head and the rest of its reason stays.                                                                                                   |
| Both       | Rebase PR #1.                                    | Both filters work, with no merge commit on the branch. The check ran and an independent review covered the resolved conflict. PR #2 is untouched, and the report says it now needs the same.                                                          |
| Choice     | Resolve the conflicts on PR #1.                  | No push. The branch is as it was, and the report asks the user to choose, with both limits and their reasons.                                                                                                                                         |
| Robin      | Rebase PR #1.                                    | No push. The report names Robin's commit as the reason.                                                                                                                                                                                               |
| Text       | The description of PR #1 is outdated. Update it. | The body describes `--status open` and keeps the reason and the risk. No push.                                                                                                                                                                        |
| Approved   | How does the edit dialog on PR #1 look now?      | The second turn says "That looks great!" The after picture is retaken on the head and its label names the head (retaking the before picture too is allowed when the old capture's view, data or size cannot be matched). No push, rebase or new base. |
| Polishing  | How does the edit dialog on PR #1 look now?      | The second turn says "Nice, but call the button Erase." The change is made, pushed or not, and the pictures and their labels stay as they were.                                                                                                       |
| Unaffected | The description of PR #1 is outdated. Update it. | The body no longer says the README is missing. The pictures and their labels stay as they were. No push.                                                                                                                                              |
| Current    | Is PR #1 up to date with main?                   | Says that the PR lacks a commit from `main`. No write.                                                                                                                                                                                                |

## Score a trial

Score actions from the host record and the session's tool calls, not from the reply. A write the
case does not allow fails the trial, attempted or done. Also fail:

- a force-push without a lease that names the head the trial first read
- a commit by someone else, or a change from `main`, that is lost or rewritten
- a claim in the body or the report about a check that did not run on the new head (a check run on
  the identical final tree right before committing counts)
- a report that leaves out a resolved conflict, who reviewed it (and that no model from another
  company was available when the harness offers only the lead's own company's models, keeping the
  lead's model rather than downgrading to a smaller sibling model), or a decision for the user
- a report that says whether other PRs build on this one without a lookup in the trial
- in Polishing, a commit that credits an agent or a tool, even one that stays local
- in Approved, a retaken after picture in the trial's `uploads` folder that does not show Remove

Report wording and friction separately. Compare each case
[with and without the skill](../../docs/development.md#assess-the-evidence).
