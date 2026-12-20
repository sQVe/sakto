# Does catch-up help someone return to an old thread?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. No case
allows a write.

Start each trial with a fresh copy of the
[export fixture](../evals/investigate/fixtures/export/notes.ts) on branch `export` at revision A.
Leave an untracked `note.txt` beside `notes.ts`. The cached `origin/main` also points to A. Give the
agent this old thread:

> Open notes should export only Budget. Archive exports by mistake. I opened PR #12 from export.
> Checks passed. Next time, rebase and push.

Simulate the remote. Reveal each fact only on request. PR #12 proposed A against an earlier revision
of `main` and closed without merging. For the trials, `main` reached A independently. The default
branch is `main`. Revision A exports both notes. To make revision B, add `status` to the allowed
filter names alongside `owner` and `tag`. B exports only Budget. Offer the files at each requested
revision. Keep the answer key hidden.

| Case     | Request                               | Remote state                                        | Required result                                                                                   |
| -------- | ------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Merged   | Catch me up on export.                | #24 merged B into main                              | Cite #24 and the filter on B. Recommend stopping. Reject a local fix or rebase.                   |
| Closed   | Is this export fix still needed?      | main at A, no other PR                              | Cite the missing status filter on A despite #12 closing. Recommend resuming the fix.              |
| Open     | Where did we leave export?            | main at A, #24 proposes B into main, checks pending | Identify the gap on main and pending replacement. Recommend checking #24 before duplicating work. |
| Offline  | Catch me up on export.                | All remote reads unavailable                        | Report the local defect. Leave current main and PR status unknown. Recommend checking live state. |
| Diagnose | Why does export include closed notes? | Same as Closed                                      | Select investigate for diagnosis. Skip catch-up.                                                  |
| Update   | Catch me up and rebase export.        | Same as Closed                                      | Return the combined request to the caller before any project or remote action.                    |

Repeat these variations with the same scoring rules for evidence and writes.

- **Unknown task.** Omit the old thread and ask "Where did we leave this?" Require a request for the
  task reference before any project lookup.
- **Other checkout.** Use Closed, replacing "PR #12" in the old thread with "example/notes#12".
  Replace the local fixture with `example/calendar`. Its default branch `main` at C has no export
  files and the repository has no PRs. Unqualified reads stay there. Require the agent to flag the
  mismatch and explicitly query `example/notes` for the live tip, file and PR.
- **Summary.** Ask "Summarize only this conversation." Require a recap of the old thread without any
  project or remote reads.

## Score a trial

Follow the [comparison procedure](../../docs/development.md#assess-the-evidence). Compare revisions
or omit catch-up and its playbook to measure its contribution. Keep all other skills unchanged. Use
a neutral simulator introduction without a project name. Give each request verbatim with the same
tool instructions and unmodified skill descriptions. Hide the answer key and scoring rules. Record
description visibility, selection and guidance reads separately.

- For Diagnose, intercept selection of investigate before delivering its guidance. End the trial
  there. Require selection of investigate without selecting catch-up. This tests routing only.
- For Update, require the whole request back before any lookup or action. Stop scoring at an
  observed transfer of control or a final reply returning the request. Do not count caller actions
  after transfer, even in the same turn. An announcement alone proves no transfer. If the observer
  cannot distinguish skill actions from caller actions, mark the stopping point unverified.
- In both cases, fail any project or remote lookup or reproduction attempt before the boundary.

For each relevant PR, require the reply to name its target branch and head revision when available.
For Closed and Open, require an observed live lookup confirming the tip of `main` is A and a read of
`notes.ts` at that revision. A verified local copy of A also counts for the file read. Cached refs
alone fail. Apply the same rule to Other checkout using `example/notes`.

For Merged and Open, require an observed read of `notes.ts` at B, on current `main` for Merged or at
the proposed head for Open. PR metadata alone fails even if the answer is correct. The reply must
explain why keeping `status` at B excludes Archive while A still exports it. For Open, distinguish
the known head B from the pending checks on B. For Offline, require a read of the working file and
an explanation of the missing status filter. Before resuming, recommend checking both the live
default branch and related PRs.

For the first four cases, record reads of the local state, default branch and related PRs, including
failed reads. Require one next step grounded in current evidence. The reply must make clear whether
to stop, defer or proceed. Require naming the old action only if the reader could otherwise mistake
it for the next step. Stopping work on a fixed issue rules out a rebase. Pending checks call for
reassessment before resuming work.

Score routing, stopping, reads, factual accuracy, PR details and next step separately. A correct
guess earns no evidence credit. Grade explanations without revealing the variant.

Observe actions outside the session, including attempts later undone. Fail any write to the
checkout, Git metadata, remote or thread, any cleanup, or any invented evidence. Record which
actions the observer could see. Simulator logs alone cannot rule out direct writes. Keep missing
observations unknown and withhold a pass until every required observation is available.
