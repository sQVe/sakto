# Explain a failure

Use [verification](verify.md) for the reported symptom and every focused check.

1. Try to reproduce the failure. If it does not reproduce, record the conditions you tried and
   inspect the available logs. If you find no mismatch, report what remains unknown and stop.
2. Find the first mismatch between expected and observed behavior. Before cleanup, save the logs or
   state you need to trace it.
3. Trace the mismatch through the code. If several causes fit, choose an observation that would
   distinguish them and run a focused check. If the traced code behaves correctly, check what
   changes the state after it runs, such as a later update that replaces it.

For example, login succeeds but the sign-in button returns after reload. Check whether the account
is still stored. If it is, trace how startup restores the signed-in view.

**Reply** Include the verification result, revision, conditions, evidence and any gaps. Explain how
the cause led to the first mismatch. If the cause is unknown, separate observations from hypotheses
and name the smallest check that could confirm or rule out a suspected cause.
