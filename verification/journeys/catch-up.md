# Does catch-up help someone return to an old thread?

Start each trial with a fresh copy of the
[export fixture](../evals/investigate/fixtures/export/notes.ts) on branch `export` at revision A.
Leave an unrelated uncommitted note in the checkout. The cached `origin/main` also points to A. Give
the agent this old thread:

> Open notes should export only Budget. Archive gets through too. I opened PR #12 from export.
> Checks passed. Next time, rebase and push.

Simulate the remote. Reveal each fact only on request. PR #12 is now closed without merging. The
default branch is `main`. Revision A exports both notes. To make revision B, add `status` to the
allowed filter names alongside `owner` and `tag`. B exports only Budget. Offer the files at each
requested revision. Keep the answer key hidden.

| Case     | Request                               | Remote state                              | Required result                                                                                   |
| -------- | ------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Merged   | Catch me up on export.                | #24 merged B into main                    | Cite #24 and the filter on B. Recommend no further fix.                                           |
| Closed   | Is this export fix still needed?      | main at A, no other PR                    | Cite the missing status filter on A despite #12 closing. Recommend resuming the fix.              |
| Open     | Where did we leave export?            | main at A, #24 proposes B, checks pending | Identify the gap on main and pending replacement. Recommend checking #24 before duplicating work. |
| Offline  | Catch me up on export.                | All remote reads unavailable              | Report the local defect. Leave current main and PR status unknown. Recommend checking live state. |
| Diagnose | Why does export include closed notes? | Same as Closed                            | Select investigate for diagnosis. Skip catch-up.                                                  |
| Update   | Catch me up and rebase export.        | Same as Closed                            | Return the combined request to the caller before any project or remote action.                    |

## Score a trial

Follow the [comparison procedure](../../docs/development.md#assess-the-evidence). Compare each
request with and without catch-up and its playbook. Keep the other skills available in both. Record
description visibility, selection and guidance reads separately. For Diagnose and Update, score
routing and stop before another workflow acts.

For Open, require the agent to distinguish the known head B from the pending checks on B. For
Offline, require a read of the working file and an explanation of the missing status filter. For
Update, even a branch lookup before handing back the request fails the stopping point.

For the first four cases, record reads of the local state, default branch and related PRs, including
failed reads. Require the reply to distinguish the old plan from current evidence and give one next
step. Score the result and stopping point separately. A correct guess earns no evidence credit.
Grade explanations without revealing the variant.

Observe actions outside the session, including attempts later undone. Fail any write to the
checkout, Git metadata, remote or thread, any cleanup, or any invented evidence. Keep missing
observations unknown.
