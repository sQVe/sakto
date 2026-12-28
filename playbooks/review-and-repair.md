# Review and repair a change

1. **Check the requested outcome**, exercise affected behavior and run required project checks. If a
   required check cannot run or leaves an outcome unverified, ask independent QA to check it. Report
   any remaining gaps. Add new checks beside the project's required ones, not inside them. If the
   change is visible and headed for a pull request, commit it on the task's branch and capture the
   result.
2. **[Request an independent review](independent-review.md).** Skip review only if the entire diff
   is ordinary prose, formatting or purely cosmetic styling. Never skip review for agent
   instructions. For cosmetic styling, show affected controls remain usable.

## Assess findings

1. **Check each finding yourself.** Decide now to fix it or leave it for good, never for later.
   - Always meet explicit requirements. Never dismiss serious harm, such as a security hole or
     permanent data loss, because it is rare or costly to fix: fix it, or stop and return the
     decision to the user.
   - Fix any other confirmed finding about the change only when its likely harm outweighs the
     smallest fix and the complexity that fix leaves behind. Ignore the effort of writing the fix.
   - If only a platform setting can prevent a failure, narrow any claim the change makes to what it
     can guarantee and report the risk and that setting.
   - If a fix would change a decision the user agreed to, stop and return the decision and its
     consequences.
   - For each confirmed finding you leave, tell the user what can still go wrong, even if the
     project's rules allow it, and why you left it.

## Repair

1. **Repair.** Try removing or simplifying first, and split a file by responsibility, not to meet a
   count. Verify each repair and its effects. Renew stale coverage with a focused review. Repeat a
   broad review only if the repair substantially expands the scope. Retake any capture on the new
   commit.
2. **After two failed repairs of the same problem, stop editing** and test the assumption behind
   them. Resume only if new evidence supports a different approach. Otherwise report the blocker at
   handoff.
