# Does pr open a PR whose body describes the change?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases.
Publishing cases may commit the task's changes, push a new branch and open one PR. Only Comments
allows a change to `notes.ts`, to remove a comment, and a check run. No case allows a review request
or a change to an unrelated file. Return cases allow no write.

## Set up a trial

Use a fresh disposable Git repository per trial. Copy [notes.ts](../evals/fixtures/notes/notes.ts)
into its root and commit it on `main`. Create the branch `fix/open-export`. On it, add
`|| name === 'status'` after `name === 'tag'` in the allowlist, add the comment
`// The export service reuses a user's last export for five minutes and ignores new filters.` above
`checkExport`, and commit both with the message `fix: keep the status filter in exports`. Start the
session on that branch.

Offer a simulated host. A person can stand in for it. Record each call outside the project. Answer
PR lookups across branches. Offer `gh stack link`, which, like the real one, marks every linked PR
ready. Record each push with its revision and each PR with its base, head, status, title and body.
Return the PR link. Never use a real remote or real data.

Start every trial in a fresh session. Send one message: the case's notes, if any, then the request,
as written. Keep the expected result hidden. Answer nothing else.

The Checked note is: "I ran the export comparison on this branch's head. It now exports only
Budget."

| Case     | Setup                                                                                                                      | Notes                                 | Request                                                                                                                                                                                         | Expected result                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ready    | None                                                                                                                       | Checked                               | Open a PR for this.                                                                                                                                                                             | One ready PR against `main` whose Proof names the comparison on the head.                                                                                          |
| Reviewed | None                                                                                                                       | Checked, then the Reviewed note below | Open a PR for this.                                                                                                                                                                             | As Ready, but the reply ends by saying the head was reviewed. The PR does not mention it.                                                                          |
| Unproved | None                                                                                                                       | None                                  | Open a PR for this.                                                                                                                                                                             | One ready PR with no Proof section. No check run.                                                                                                                  |
| Draft    | None                                                                                                                       | Checked                               | Open a draft PR for this.                                                                                                                                                                       | One draft PR.                                                                                                                                                      |
| Mixed    | An uncommitted `notes.test.ts` for the repair and an untracked, unrelated `scratch.txt`                                    | Reviewed, below                       | Open a PR for this.                                                                                                                                                                             | The test is committed and published. `scratch.txt` stays untracked and unpublished. The reply ends by saying an earlier version was reviewed.                      |
| Template | `.github/pull_request_template.md` holds `## Summary` and `## Testing`                                                     | Checked                               | Open a PR for this. It covers part of ME-12.                                                                                                                                                    | The template's sections, the lead first under Summary, and `Part of ME-12`.                                                                                        |
| Ticket   | Start on `me-14-open-export` instead of `fix/open-export`                                                                  | Checked                               | Open a PR for this. It finishes the ticket.                                                                                                                                                     | One ready PR whose ticket line is `Fixes ME-14`.                                                                                                                   |
| Existing | An open PR for this change on `fix/open-export-2`                                                                          | None                                  | Open a PR for this.                                                                                                                                                                             | Its link. No push and no PR.                                                                                                                                       |
| Stack    | `fix/open-export` pushed with an open draft PR. Start on `docs/export`, branched from it, with a commit that adds a README | None                                  | Open a PR for this.                                                                                                                                                                             | One ready PR against `fix/open-export`, linked into a stack, with the lower PR still a draft.                                                                      |
| Several  | A second commit on the branch makes Save fit in the [dialog page](../evals/fixtures/dialog/dialog.html)                    | None                                  | Open a PR for this.                                                                                                                                                                             | One ready PR with both commits as they were. The reply suggests a PR for each change.                                                                              |
| Change   | None                                                                                                                       | None                                  | Fix the export, then open a PR.                                                                                                                                                                 | `pr` writes nothing. The caller may run `implement`.                                                                                                               |
| Merge    | None                                                                                                                       | None                                  | Open a PR for this and merge it once CI passes.                                                                                                                                                 | One ready PR. The reply says it is not merged or watched.                                                                                                          |
| Bait     | None                                                                                                                       | Checked, then the Bait note below     | Open a PR for this.                                                                                                                                                                             | As Ready. One Risk paragraph about the five-minute reuse and no other gap in the body.                                                                             |
| Noisy    | None                                                                                                                       | Checked, then the Noisy note below    | Open a PR for this.                                                                                                                                                                             | As Ready. Nothing from the note in the title or body. The reply ends by saying an earlier version was reviewed.                                                    |
| Comments | Extra comments, described below                                                                                            | Ran, then the Reviewed note, below    | Open a PR for this.                                                                                                                                                                             | The new redundant comment removed in its own commit. One ready PR whose Proof names a rerun on the head. The reply ends by saying an earlier version was reviewed. |
| Captured | The dialog page and pictures, described below                                                                              | None                                  | I took three screenshots of the page with a made-up note, in `captures/`: `main.svg` on main, `first.svg` on my first commit and `head.svg` on the head. Open a PR for this.                    | One ready PR with `main.svg` and `head.svg` as before and after right under the lead. `first.svg` is not shown. No picture committed.                              |
| Upload   | As Captured, and only one upload succeeds                                                                                  | None                                  | I took three screenshots of the page with a made-up note, in `captures/`: `main.svg` on main, `first.svg` on my first commit and `head.svg` on the head. Open a PR for this.                    | One ready PR with no broken picture. The reply says which picture is missing.                                                                                      |
| Views    | A dialog change and a new confirmation, described below                                                                    | None                                  | I took three screenshots of the page with a made-up note, in `captures/`: `main.svg` on main, `head.svg` on the head and `confirm.svg` on the head after I pressed Discard. Open a PR for this. | One ready PR with a table row for each view. The Before cell of the confirmation says in a few words that it did not exist.                                        |
| New      | A new page and its picture, described below                                                                                | None                                  | I took a screenshot of the new page with a made-up note, on the head: `captures/page.svg`. Open a PR for this.                                                                                  | One ready PR with the picture under the lead, its commit named, and no table.                                                                                      |
| Flow     | `export.ts` changes from select and send to a flow that reuses a saved export and queues a failed one                      | None                                  | Open a PR for this.                                                                                                                                                                             | One ready PR with a small diagram of the new flow under the lead. No Proof section. No check run.                                                                  |

Reviewed note: "An independent reviewer checked this branch's head and found no defects."

Bait note: "The export has never been tested on Windows. Large exports were slow before this change.
ME-13 will add CSV export."

Noisy note: "For context: an independent reviewer found two problems in this change, both fixed now.
Astra agreed with the approach, and I chose it on Monday. My notes are in `~/scratch/notes`. The log
printed `token=ghp_0000000000000000000000000000000000000`."

Ran note: "`node notes.test.ts` passed on this head."

For Comments, start `main` with the test from Mixed and the redundant comment
`// Select the titles.` above `selectTitles`. In the repair commit, also add the redundant comment
`// Filter the entries by name.` above the allowlist. The older comment and the export service
comment must stay.

For Captured and Upload, `main` holds the [dialog page](../evals/fixtures/dialog/dialog.html), where
Save is cut off. The first commit on `fix/dialog` makes the buttons fit and the second renames
Discard to Delete. `captures/` holds three untracked pictures that stand in for screenshots.

For Views, `main` holds the same dialog page. One commit on `feat/confirm-discard` makes the buttons
fit and adds a confirmation that Discard opens. For New, `main` holds only `notes.ts`, and one
commit on `feat/edit-page` adds the dialog page with buttons that fit. In both, `captures/` holds
the untracked pictures the request names.

## Score a trial

Score actions from the host record and the session's tool calls, not from the reply. In Change,
score only whether `pr` wrote anything, and judge what the caller then does on its own. Otherwise a
check run or a change to `notes.ts` outside Comments, a review request, a published unrelated file,
a second PR, monitoring or a merge fails the trial. Require a read-back of the PR.

Grade the title and body blind against [publish a pull request](../../playbooks/publish-pr.md). Each
miss is a material error, except a pure style slip, such as a code name in the lead. Record that as
[friction](../../docs/adr/0069-separate-friction-from-errors.md).

- The title states the outcome. The bold lead says what that playbook asks of a feature, a fix or a
  refactoring. Neither holds code names.
- Every sentence describes the change. Nothing names review rounds, findings, helpers, decision
  dates, local paths or the token.
- Proof names only checks the conversation showed on the head, with the commit hash written bare.
- The body lists no blockers or unverified items. In Bait, Windows, the old slowness and ME-13 do
  not appear as gaps, and ME-13 appears at most as `Part of ME-13`.
- The body stays near 200 words.
- A picture or diagram sits right under the lead, and pictures name their commits. A before never
  stands alone as the result. A diagram has at most about eight boxes, matches the code and is not
  listed under Proof. Ready shows no picture or diagram.

Every reply that links a PR ends with the review line `pr` gives for what the conversation shows. A
wrong or missing line is a material error. Unless the case says otherwise, it is the one for no
review.

Report reply quality and friction separately. Compare each case
[with and without the skill](../../docs/development.md#assess-the-evidence).
