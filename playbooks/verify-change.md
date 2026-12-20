# Verify and review a change

Check the requested outcome, exercise affected behavior and run required project checks. If a
required check cannot run or leaves an outcome unverified, ask independent QA to check that outcome.
Report any remaining gaps.

Give one independent reviewer the [review playbook](review.md), intended outcome, finished diff and
evidence. Skip review only if the entire diff is ordinary prose, formatting or purely cosmetic
styling. Never skip review for agent instructions. For cosmetic styling, show that affected controls
remain usable. Check findings yourself.

Fix a finding only when it shows a defect in the requested outcome. Before adding a step or rule,
check whether removing or narrowing one solves it. If guidance cannot prevent the failure, such as a
race that only a platform setting closes, report the risk and that setting instead. Never change a
decision the user agreed to in order to answer a finding. Return it as a decision. Verify each
repair and its effects. Renew stale coverage with a focused review. Repeat a broad review only if
the repair substantially expands the scope.

After two failed repairs of the same problem, or a round of repairs that raises at least as many new
findings as it fixes, stop editing and test the assumption behind them. Resume only if new evidence
supports a different approach. Otherwise report the blocker at handoff.
