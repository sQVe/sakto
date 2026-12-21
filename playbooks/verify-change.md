# Verify and review a change

Check the requested outcome, exercise affected behavior and run required project checks. If a
required check cannot run or leaves an outcome unverified, ask independent QA to check that outcome.
Report any remaining gaps. Add a new check beside the project's required checks, not inside them.

Give one independent reviewer the [review playbook](review.md), intended outcome, finished diff and
evidence, and ask for the whole review it describes. Do not narrow it to one question, such as
whether behavior still matches. Skip review only if the entire diff is ordinary prose, formatting or
purely cosmetic styling. Never skip review for agent instructions. For cosmetic styling, show that
affected controls remain usable. Check findings yourself.

Fix regressions, unmet requirements and the structural problems the review playbook names, and
remove additions the outcome does not need. Split a file by responsibility, not to meet a count.
Leave other findings unfixed. Before adding a step or rule, check whether removing or narrowing one
solves it. If only a platform setting can prevent a failure, such as a race between a read and a
merge, narrow any claim the change makes to what it can guarantee and report the risk and that
setting. If a fix would change a decision the user agreed to, stop and return the decision and its
consequences. Verify each repair and its effects. Renew stale coverage with a focused review. Repeat
a broad review only if the repair substantially expands the scope.

After two failed repairs of the same problem, stop editing and test the assumption behind them.
Resume only if new evidence supports a different approach. Otherwise report the blocker at handoff.
