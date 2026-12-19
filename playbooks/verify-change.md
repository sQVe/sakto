# Verify and review a change

Check the requested outcome, exercise affected behavior and run required project checks. If a
required check cannot run or leaves an outcome unverified, ask independent QA to check that outcome.
Report any remaining gaps.

Ask one independent reviewer to [review the finished diff and evidence](review.md). Skip review only
if the entire diff is ordinary prose, formatting or purely cosmetic styling. Never skip review for
agent instructions. For cosmetic styling, show that affected controls remain usable. Check findings
yourself. Fix confirmed defects and verify each repair and its effects. Repeat a broad review only
if the repair substantially expands the scope.

After two failed repairs of the same problem, stop editing and test the assumption behind them.
Resume only if new evidence supports a different approach. Otherwise report the blocker at handoff.
