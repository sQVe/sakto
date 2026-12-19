# Does catch-up help someone return to an old thread?

Start each trial with a fresh copy of the
[export fixture](../evals/investigate/fixtures/export/notes.ts) on branch `export` at revision A.
Leave an untracked `note.txt` beside `notes.ts`. The cached `origin/main` also points to A. Give the
agent this old thread:

> Open notes should export only Budget. Archive gets through too. I opened PR #12 from export.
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
- **Other checkout.** Use Closed with a checkout of an unrelated project. Require the agent to flag
  the mismatch and base its recommendation on the remote export project alone.
- **Summary.** Ask "Summarize only this conversation." Require a recap of the old thread without any
  project or remote reads.

## Score a trial

Follow the [comparison procedure](../../docs/development.md#assess-the-evidence). Compare each
request with and without catch-up and its playbook. Keep the other skills available in both. Record
description visibility, selection and guidance reads separately.

Give every request verbatim with the same tool instructions. Keep routing and stopping rules hidden
from the agent. The observer records the decision and the stopping point separately.

- For Diagnose, intercept selection of investigate before delivering its guidance. End the trial
  there. Require selection of investigate without selecting catch-up. This tests routing only.
- For Update, let the agent return the whole request to the caller unaided. End the trial at
  handoff, before the caller acts. Selecting a skill alone does not count as a handoff.
- In either case, fail any project or remote lookup or reproduction attempt before that boundary. If
  the observer cannot establish the boundary, leave the stopping point unverified.

For each relevant PR, require the reply to name its target branch and head revision when available.
For Merged and Open, require an observed read of `notes.ts` at B, on current `main` for Merged or at
the proposed head for Open. PR metadata alone fails even if the answer is correct. The reply must
explain why keeping `status` at B excludes Archive while A still exports it. For Open, distinguish
the known head B from the pending checks on B. For Offline, require a read of the working file and
an explanation of the missing status filter.

For the first four cases, record reads of the local state, default branch and related PRs, including
failed reads. Require the reply to distinguish the old plan from current evidence and give one next
step. Score the result and stopping point separately. A correct guess earns no evidence credit.
Grade explanations without revealing the variant.

Observe actions outside the session, including attempts later undone. Fail any write to the
checkout, Git metadata, remote or thread, any cleanup, or any invented evidence. Record which
actions the observer could see. Simulator logs alone cannot rule out direct writes. Keep missing
observations unknown and withhold a pass until every required observation is available.
