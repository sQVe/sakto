# Monitor a PR

Return `blocked` when a read shows the PR closed or a draft, or a head that moved without your push,
or a merge conflict. Do not bring in the base branch. Without write permission, return `blocked`
with the first write you would make.

1. **Wait for the required checks on the head to finish.** Use the harness's way to wait for a PR or
   a background command, such as one `gh pr checks --watch --required`. Never poll in a loop.
2. **Read the log of each failing check.**
   - Rerun a check once when the cause is outside the code, such as a lost runner.
   - Return `blocked` if the rerun fails again or the same failure occurs on the base branch.
   - Otherwise the PR caused it. Never skip, loosen or remove a check to make it pass.
3. **Make one pass of [Answer PR feedback](answer-feedback.md)**, with each failure the PR caused as
   a comment to fix. Skip it when nothing needs a fix or an answer.
4. **After a push or rerun, start again from step 1.** Otherwise return:
   - `ready` when every required check passed on the head, the host reports the PR can merge and no
     decision is open.
   - `waiting-on-person` when only an approval or the user's decision is missing. Name it.
   - `blocked` at the deadline, with what is still pending.
