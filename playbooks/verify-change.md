# Verify and review a change

Check the requested outcome, exercise affected behavior and run required project checks. If a
required check cannot run or leaves an outcome unverified, ask independent QA to check that outcome.
Report any remaining gaps. Add a new check beside the project's required checks, not inside them.

Give one independent reviewer the [review playbook](review.md), intended outcome, finished diff and
evidence, and ask for the whole review it describes. Do not narrow it to one question, such as
whether behavior still matches. Skip review only if the entire diff is ordinary prose, formatting or
purely cosmetic styling. Never skip review for agent instructions. For cosmetic styling, show that
affected controls remain usable. Check findings yourself.

Always meet explicit requirements. Fix any other confirmed finding about the change only when its
likely harm outweighs the smallest fix and the complexity that fix leaves behind. Ignore the effort
of writing the fix. Decide now to fix it or to leave it for good, never for later. Try removing or
simplifying first, and split a file by responsibility, not to meet a count. Never dismiss serious
harm, such as a security hole or permanent data loss, because it is rare or costly to fix: fix it,
or stop and return the decision to the user. Tell the user about each confirmed defect you leave and
why. If only a platform setting can prevent a failure, such as a race between a read and a merge,
narrow any claim the change makes to what it can guarantee and report the risk and that setting. If
a fix would change a decision the user agreed to, stop and return the decision and its consequences.
Verify each repair and its effects. Renew stale coverage with a focused review. Repeat a broad
review only if the repair substantially expands the scope.

After two failed repairs of the same problem, stop editing and test the assumption behind them.
Resume only if new evidence supports a different approach. Otherwise report the blocker at handoff.
