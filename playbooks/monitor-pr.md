# Monitor a PR

Start with the PR, the head it was handed over with, a deadline and whether you may write. Without
write permission, return `blocked` with what you would repair as soon as a repair is needed.

Each round:

1. Read the whole state: head, draft or closed, whether the host reports it can merge, required
   checks on the current head, reviews, open threads, merge queue and auto-merge.
2. If the PR closed or turned into a draft, or the head moved to a commit you did not push, return
   `blocked` with the new state.
3. Read every open thread and failing check before any repair. If a comment raises a product
   decision, return `blocked` with the decision before any push.
4. For a failing required check, read its log. Repair a cause in the PR through
   [Verify and review a change](verify-change.md). When the log shows a cause outside the code,
   rerun the check, at most once per run. If it fails again, or the same failure occurs on the base
   branch, return `blocked`. Never skip a test, raise a timeout, edit CI configuration or loosen a
   check to pass.
5. Check each review finding yourself. Repair confirmed defects through
   [Verify and review a change](verify-change.md). Bring in the base branch only to resolve a
   conflict or when a branch rule requires it. Bring in no other branch.
6. Push repairs as new commits. Never force-push. Read back the head, then reply once on each thread
   you acted on. Resolve a thread only when its fix commit is in the head. Answer a declined finding
   with a short reason. Leave it, questions and disagreements open.

Return `ready` when every required check completed and passed on the current head, the host reports
the PR can merge, each required approval came after your last push and no question or disagreement
on a thread awaits its reviewer. Approvals count from before the run if you pushed nothing. A
required check that has not started after a short grace period is a blocker, never a pass.

Return `waiting-on-person` when checks are done and only a person is missing: an approval, a reply
to a question or disagreement, or an open thread on a branch that requires resolved conversations.
Name who.

Otherwise wait for the next CI, bot or queue event through the harness. At the deadline, or if the
harness cannot wait, return `blocked` with what is still pending.
