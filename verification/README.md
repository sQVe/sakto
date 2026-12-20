# Verification

See [Write and assess a skill](../docs/development.md#write-and-assess-a-skill) to choose cases and
judge the evidence. Run a skill's cases with `pnpm run evals run <skill>` as described in
[Run the cases live](../docs/development.md#run-the-cases-live). Scorecards live in
`verification/evals/results/` and live evidence under `~/.local/share/sakto/evidence/`.

Run the [getme cases](journeys/getme.md) by hand with a live agent to check how the agent handles
corrections, unstated assumptions and unclear requests before starting work.

Run the [huh cases](journeys/huh.md) by hand with a live agent. Check whether the agent keeps the
meaning and stops after one reply.

Use the [catch-up cases](journeys/catch-up.md) to check how an agent handles stale thread history,
replacement PRs and missing evidence.

Run the [brainstorm cases](journeys/brainstorm.md) by hand with a live agent in a disposable
repository. Check that the agent asks before coding, declines edits before agreement and saves the
design.

Use the [implement cases](journeys/implement.md) to test a repair, a missing check, an existing PR,
a local fix and a diagnosis request. Use the [feature cases](journeys/implement.md#feature-cases) to
compare adding CSV export with asking for advice. Use the
[refactoring and docs cases](journeys/implement.md#refactoring-and-docs-cases) to check a kept and a
discarded refactoring and a README change. Run all sets by hand with a live agent.

Run the [huddle cases](journeys/huddle.md) by hand with a live agent to check that helpers answer
independently, cited claims get checked and nothing changes.

Run the [full-stop cases](journeys/full-stop.md) by hand against a simulated GitHub service, then on
a disposable repository. Check that the PR reaches ready, nothing merges and nothing is written
where the grant does not allow it.

Use the [investigate journey](journeys/investigate.md) to review an answer about login or export.
Use the [evals](evals/README.md) to plan an investigate comparison, check fixtures or grade saved
trials.

Follow [development setup](../docs/development.md) before running checks. Use disposable profiles
and synthetic projects. Save private evidence outside Git. After the final check, close only the
tabs and browsers you opened and remove temporary projects you created. Reopen the saved evidence
after cleanup.

## Check a page interactively

Use the [T3 browser](../docs/adr/0007-support-t3-code.md) first when it supports the requested
environment and keeps test data separate from real user data. Otherwise use a browser that meets
both requirements. If none does, report what you could not verify.

Capture a screenshot for a layout or a recording for an interaction. Inspect it and show the user
what it demonstrates. For [automated login checks](evals/README.md#check-login-in-chromium), use the
test runner's isolated Chromium setup.

## Maintainer archive

The original evaluation machine keeps private evidence and pinned readers under
`~/.local/state/sakto/history/<revision>/`. This archive is separate from the checkout. On another
machine, obtain the matching reader and evidence from the maintainer. The retired study is in
`befcf1d/cross-02/`. If Git still has the object, recover the study with
`git archive befcf1d -- verification/experiments/cross-02`. The original experiment.tar.gz has
SHA-256 `da75983c78b43f60678281dbfaded4dfb6473b82885b47d266462c5b7ffe6476`. Its three invocation
conditions answer a different question from revision comparisons.
