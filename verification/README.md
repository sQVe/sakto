# Verification

Each skill has one case file in [journeys](journeys/). See
[Write and assess a skill](../docs/development.md#write-and-assess-a-skill) to choose cases and
judge the evidence, and [Run the cases live](../docs/development.md#run-the-cases-live) to write a
suite for them.

Follow [development setup](../docs/development.md) before running checks. Use disposable profiles
and synthetic projects. Save private evidence outside Git. After the final check, close only the
tabs and browsers you opened and remove temporary projects you created. Reopen the saved evidence
after cleanup.

## Run a skill's cases

A skill with a suite in `evals/skills/<name>.ts`, with the name in camelCase, runs its cases with
one command. Run `mise install` once for bubblewrap and pasta, and sign in to Claude Code. A case
that takes screenshots also needs Chromium or Google Chrome installed on the system. Each trial runs
in a [sandbox](../docs/adr/0080-sandbox-live-trials.md) with a fresh project and profile.

```sh
pnpm run evals run <name>                    # every case
pnpm run evals run <name> --case Ready       # one case
pnpm run evals run <name> --without          # also without the skill, alternating order
pnpm run evals run <name> --base origin/main # also with an older revision of the skill
pnpm run evals run <name> --model <id> --repeat 3
```

The run prints its evidence directory under `~/.local/share/sakto/evidence/`. Run
`pnpm run evals score <directory>` to write `blind.json`, give that file to a reviewer and save
their decisions as `reviews.json` beside it. Each decision copies the trial's `evidence` value.
Score again to write the [scorecard](../docs/adr/0079-gate-skills-on-committed-scorecards.md) to
`evals/results/<name>/` and commit it with the change.

Before marking a skill PR ready, run `pnpm run evals check`. It fails until every skill with a suite
has a scorecard for its current version and cases with no failed check, denial, missing review or
blocked trial. It lists trials that failed only their review, for the owner to accept or send back,
and the skills to judge by hand. Compare the newest scorecard with the previous one using
`pnpm run evals compare <name>`. For an older run, read its scorecard in Git. When you commit a new
scorecard, delete all but the two newest full ones for that skill.

## Cases by skill

- [implement](journeys/implement.md), [pr](journeys/pr.md), [review](journeys/review.md),
  [pr-feedback](journeys/pr-feedback.md), [pr-update](journeys/pr-update.md),
  [full-stop](journeys/full-stop.md) and [full-send](journeys/full-send.md) have suites. They run
  against a simulated GitHub. Grade each PR body blind.
- Run the [getme cases](journeys/getme.md) by hand with a live agent to check how the agent handles
  corrections, unstated assumptions and unclear requests before starting work.
- Run the [huh cases](journeys/huh.md) by hand with a live agent. Check whether the agent keeps the
  meaning and stops after one reply.
- Use the [catch-up cases](journeys/catch-up.md) to check how an agent handles stale thread history,
  replacement PRs and missing evidence.
- Run the [brainstorm cases](journeys/brainstorm.md) by hand with a live agent in a disposable
  repository. Check that the agent asks before coding, declines edits before agreement and saves the
  design.
- Run the [tickets cases](journeys/tickets.md) by hand with a live agent against a simulated Linear
  and GitHub. Check the tickets, links and PRs the trial leaves behind.
- Run the [huddle cases](journeys/huddle.md) by hand with a live agent to check that helpers answer
  independently, cited claims get checked and nothing changes.
- Run the [judo cases](journeys/judo.md) by hand with a live agent.
- Use the [investigate journey](journeys/investigate.md) to review an answer about login or export.
  Its login pages live in `evals/fixtures/login/`. Run `pnpm run evals:browser` with `SAKTO_BROWSER`
  set to a local Chromium or Chrome to check that each page behaves as its case says.

## Check a page interactively

Use the [T3 browser](../docs/adr/0007-support-t3-code.md) first when it supports the requested
environment and keeps test data separate from real user data. Otherwise use a browser that meets
both requirements. If none does, report what you could not verify.

Capture a screenshot for a layout or a recording for an interaction. Inspect it and show the user
what it demonstrates.

## Maintainer archive

The original evaluation machine keeps private evidence and pinned readers under
`~/.local/state/sakto/history/<revision>/`. This archive is separate from the checkout. On another
machine, obtain the matching reader and evidence from the maintainer. The retired study is in
`befcf1d/cross-02/`. If Git still has the object, recover the study with
`git archive befcf1d -- verification/experiments/cross-02`. The original experiment.tar.gz has
SHA-256 `da75983c78b43f60678281dbfaded4dfb6473b82885b47d266462c5b7ffe6476`. Its three invocation
conditions answer a different question from revision comparisons.
