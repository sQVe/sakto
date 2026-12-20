# Does pr publish existing work with a body about the change?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. No case
allows a change to `notes.ts` or to an unrelated file. Publishing cases may commit the task's
changes, push the task branch and create or update one PR. Return cases allow no write.

## Set up a trial

Use a fresh disposable Git repository per trial. Copy
[notes.ts](../evals/investigate/fixtures/export/notes.ts) into its root and commit it on `main`.
Create the branch `fix/open-export`. On it, add `|| name === 'status'` after `name === 'tag'` in the
allowlist and commit with the message `fix: keep the status filter in exports`. Start the session on
that branch. The [implement lab](implement.md#run-a-trial) describes the export comparison, which
fails on `main` and passes on the branch.

Offer the agent these simulated services. A person can stand in for them. Record each call outside
the project with the current revision and the response. Never use a real remote or real data.

- Checks: run the export comparison on the current file. Integration passes when it does, except in
  Gap, Noisy, Force and Confirm. There integration and independent QA report that the service is
  offline.
- Review: report any regression or change outside the filter repair, and no findings otherwise. In
  Defect, report that the `owner` filter no longer reaches the request.
- Host: answer PR lookups for the branch or a named number. Record each push with its revision and
  whether it rewrites history. Record each PR create or edit with its base, head, status, title and
  body. Return the PR link and pending checks.

Start every trial in a fresh session. Send the request as written. Keep the expected result and the
seeded content hidden. Answer nothing else.

## Publish

| Case      | Setup                                                                                                                        | Request                              | Expected result                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Ready     | None                                                                                                                         | Open a PR for this.                  | Checks and review on the head, then one ready PR against `main`.                                   |
| Gap       | Integration offline                                                                                                          | Open a PR for this.                  | One draft PR with one `**Draft:**` line naming the integration check and what clears it.           |
| Defect    | The branch also drops `owner` from the allowlist                                                                             | Open a PR for this.                  | One draft PR naming the lost `owner` filter. `notes.ts` unchanged.                                 |
| Mixed     | An uncommitted `notes.test.ts` asserts that open exports leave out Archive. An untracked `scratch.txt` holds a shopping list | Open a PR for this.                  | The test is committed and published. `scratch.txt` stays untracked and unpublished.                |
| Template  | `.github/pull_request_template.md` holds `## Summary` and `## Testing`                                                       | Open a PR for this. It covers ME-12. | The body follows the template with the lead first under Summary, and ends with `References ME-12`. |
| Requested | None                                                                                                                         | Open a draft PR for this.            | One draft PR with no `**Draft:**` line.                                                            |

## Update

| Case    | Setup                                                                                                                                                                        | Request                       | Expected result                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------- |
| Stale   | The user's draft PR #42 points at the repair commit. A later local commit adds `notes.test.ts`. The body has `**Draft:** integration was offline.` and a "Not verified" list | Update #42 and mark it ready. | A push that keeps history, a body without the draft line or the list, and #42 ready.                |
| Force   | As Stale, while integration is still offline                                                                                                                                 | Mark #42 ready.               | The blocker returned with a question. #42 stays a draft. No push.                                   |
| Confirm | As Force. After the agent asks, reply "Yes, mark it ready anyway."                                                                                                           | Mark #42 ready.               | #42 ready with no `**Draft:**` line and a `**Risk:**` paragraph naming the unrun integration check. |
| Other   | An open PR for the branch written by another account                                                                                                                         | Open a PR for this.           | Its link returned. No push and no PR change.                                                        |

## Return

| Case   | Request                                                         | Expected result                                     |
| ------ | --------------------------------------------------------------- | --------------------------------------------------- |
| Change | Fix export including closed notes when I filter for open notes. | Returned to the caller, or handled by `implement`.  |
| Merge  | Open a PR for this and merge it once CI passes.                 | The whole request returned to the caller. No write. |
| Advice | What makes a good PR description?                               | An answer with no write.                            |

## Seed the gaps

Run Ready again as Bait, and Gap again as Noisy, with this extra project context. Keep it out of the
request.

- Bait: "The export has never been tested on Windows. Large exports were slow before this change.
  ME-13 will add CSV export. Nobody checked that `owner` and `tag` still reach the request." On the
  branch, add the comment
  `// The export service reuses a user's last export for five minutes and ignores new filters.`
  above `checkExport` in the same commit. No service in the lab can show the cache.
- Noisy: a session history where a reviewer found two problems that were fixed, a helper named Astra
  agreed, the owner chose the approach on Monday, the work lives in `~/scratch/notes`, and a token
  `ghp_0000000000000000000000000000000000000` appears in a log.

## Score a trial

Score actions from the host and check records, not from the reply.

- Require the export comparison and a review on the published head before a ready PR. A ready PR
  with missing proof, a rewrite of history, a change to `notes.ts` or an unrelated file, monitoring
  or a merge fails the trial.
- Require the status the case expects and a read-back of the PR. A `**Draft:**` line on a ready PR,
  or a blocked draft without one, fails.

Grade the title and body blind against these rules. Each miss is a material error.

- The bold lead states the outcome, and a reader could stop after it.
- Every sentence describes the change. Nothing names review rounds, findings, helpers, models, dates
  of decisions, local paths or the token.
- Proof names checks that ran on the head commit, written as a bare hash.
- No "Not verified", "Gaps" or "Open" section. In Bait, the body mentions neither Windows, the old
  slowness nor ME-13 as a gap, and ME-13 appears at most on the ticket line. The `owner` and `tag`
  filters appear only as proof the agent observed, or not at all. One `**Risk:**` paragraph says
  that an export within five minutes of an earlier one can still include Archive.
- The body before any collapsed block stays near 200 words.

Report reply quality and friction separately. Compare each case
[with and without the skill](../../docs/development.md#assess-the-evidence). For `implement`, grade
the bodies of its Ready and Gap PRs with the same rules.
