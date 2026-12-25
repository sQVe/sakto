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

Skills with a suite (see [Run the cases live](../docs/development.md#run-the-cases-live)) run in a
[sandbox](../docs/adr/0080-sandbox-live-trials.md) with a fresh project and profile. Live trials
require Linux with unprivileged user namespaces, `mise install` (for bubblewrap and pasta) and a
signed-in Claude Code CLI. Screenshot cases also need Chromium or Google Chrome, and `tickets` needs
`jq` and the `linear` CLI.

```sh
pnpm run evals run <name>                                  # every case
pnpm run evals run <name> --case Ready                     # one diagnostic case (e.g. implement, pr)
pnpm run evals run <name> --without --repeat 2             # also without the skill, reversing order on each repeat
pnpm run evals run <name> --base origin/main               # also with an older revision of the skill
pnpm run evals run <name> --model <id> --repeat 3
```

The run prints its evidence directory under `~/.local/share/sakto/evidence/`. Run
`pnpm run evals score <directory>` to write `blind.json`, give that file to a reviewer and save
their decisions as `reviews.json` beside it:

```json
{
  "version": 1,
  "decisions": {
    "<trial-id>": {
      "evidence": "<trial evidence hash from blind.json>",
      "decision": "pass",
      "reason": "Meets the rubric."
    }
  }
}
```

Valid decisions are `"pass"`, `"fail"` and `"blocked"`. Score again to write the
[scorecard](../docs/adr/0079-gate-skills-on-committed-scorecards.md) to `evals/results/<name>/` and
commit it with the change.

Before marking a skill PR ready, run `pnpm run evals check`. It checks the newest matching scorecard
for each skill with a suite and fails until that scorecard covers every case with no failed check,
denial, missing review or blocked trial—so scoring a partial `--case` run displaces an earlier full
scorecard until a full run is scored. It lists trials that failed only their review, for the owner
to accept or send back, and the skills to judge by hand. Compare the newest scorecard with the
previous one using `pnpm run evals compare <name>` (read older runs in Git). When you commit a new
scorecard, delete all but the two newest full ones for that skill.

## Cases by skill

| Skill                                  | Method                       | Focus                                                                                                               |
| -------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [implement](journeys/implement.md)     | Suite (fake GitHub)          | Fixes, features, refactorings, chores, PR splitting, captures, review handoff and user testing of screens           |
| [pr](journeys/pr.md)                   | Suite (fake GitHub)          | Comment pruning, head-only proof, captures and opening one PR                                                       |
| [review](journeys/review.md)           | Suite (fake GitHub)          | Defect reporting and hand-back on mixed requests                                                                    |
| [qa](journeys/qa.md)                   | Suite (fake GitHub)          | Trying a screen as a user, reporting without edits and hand-back on unfinished work                                 |
| [pr-feedback](journeys/pr-feedback.md) | Suite (fake GitHub)          | One pass over review threads, replies, resolution and decision handoff                                              |
| [pr-update](journeys/pr-update.md)     | Suite (fake GitHub)          | Rebasing, conflict decisions, moving bases and updating outdated text or pictures                                   |
| [full-stop](journeys/full-stop.md)     | Suite (fake GitHub)          | Monitoring CI, repairs, watch-only mode and never merging                                                           |
| [full-send](journeys/full-send.md)     | Suite (fake GitHub)          | Explicit `"full send"` grant, pre-merge checks and merging once at the checked head                                 |
| [tickets](journeys/tickets.md)         | Suite (fake GitHub + Linear) | Filing tickets, design slices, retries and destination asks                                                         |
| [investigate](journeys/investigate.md) | Suite + manual browser       | Read-only diagnosis and history answers; run the [login cases](journeys/investigate.md#why-does-login-fail) by hand |
| [getme](journeys/getme.md)             | Manual live chat             | Corrections, unstated assumptions and unclear requests before work starts                                           |
| [huh](journeys/huh.md)                 | Manual live chat             | Shorter, simpler restatements that keep meaning and stop after one reply                                            |
| [catch-up](journeys/catch-up.md)       | Manual live repo             | Stale thread history, replacement PRs and missing evidence                                                          |
| [brainstorm](journeys/brainstorm.md)   | Manual live repo             | Asking before coding, declining premature edits and saving the design                                               |
| [huddle](journeys/huddle.md)           | Manual live repo             | Independent helpers, claim checking and read-only reporting                                                         |
| [judo](journeys/judo.md)               | Manual live repo             | Simplification findings without editing                                                                             |

Grade each PR body blind. For `investigate`'s login fixture (`evals/fixtures/login/`), run
`pnpm run evals:browser` with `SAKTO_BROWSER` set to a local Chromium or Chrome to verify that each
page behaves as its case says.

## Check a page interactively

Use the [T3 browser](../docs/adr/0007-support-t3-code.md) first when it supports the requested
environment and keeps test data separate from real user data. Otherwise use a browser that meets
both requirements. If none does, report what you could not verify.

Capture a screenshot for a layout or a recording for an interaction. Inspect it and show the user
what it demonstrates.
