# Monitor the selected PRs

Use one deadline, two hours after the request. Monitor one PR at a time, lowest first. After pushing
to a PR, run `pr-update` on each selected PR stacked above it before monitoring that PR. Leave
unselected PRs alone.

## For each PR

Read the PR's state before you wait or write. Return `blocked` when any read shows the PR closed or
a draft, or a head that moved without your push. Without write permission, return `blocked` with the
first write you would make.

On a merge conflict, run `pr-update` once and start again. If it stops or the PR conflicts again,
return `blocked`. Never run it for a PR that is only behind.

1. **Wait for the required checks on the head to finish.** Use the harness's way to wait for a PR or
   a background command, such as one `gh pr checks --watch --required`, and stop it at the deadline.
   Never poll in a loop. If a required check has not started, or the host is still working out
   whether the PR can merge, wait again.
2. **Read the log of each failing check.**
   - Rerun a check once when the cause is outside the code, such as a lost runner.
   - Return `blocked` if the rerun fails again, or if the base branch fails the same way and fixing
     that is not what the PR sets out to do.
   - Otherwise it is the PR's to fix. Never skip, loosen or remove a check to make it pass.
3. **Make one pass of [Answer PR feedback](answer-feedback.md)**, with each failure that is the PR's
   to fix as a comment. Skip it only after you read every open review thread, review and PR comment
   and nothing needs a fix or an answer. `gh pr view` leaves out inline threads.
4. **After a push or rerun, start again from step 1.** Otherwise return:
   - `ready` when every required check passed on the head, the host reports the PR can merge and no
     decision is open.
   - `waiting-on-person` when only an approval or the user's decision is missing. Name it.
   - `blocked` at the deadline, or when anything else stops the merge, such as a branch behind its
     base. Name what is pending or missing.

   Before you return `ready`, or `waiting-on-person` for an approval, look for a picture in the PR's
   body that a later commit made wrong. If there is one, run `pr-update` for the pictures only, and
   report any it removed. If one is still wrong, return `blocked`.
