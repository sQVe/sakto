# Compare skill revisions

To run a skill's cases live, see [Run the cases live](../../docs/development.md#run-the-cases-live).
This page covers the offline `investigate` comparison.

Start in the repository root after [development setup](../../docs/development.md). Each planned pair
asks the same question in two disposable projects. Only the installed skill bundle changes. The
runner follows links to shared guidance, includes uncommitted candidate edits and reverses the order
on the next repeat.

## Check setup offline

Codex, Claude Code and Antigravity are offline only. The runner refuses `run` before looking up
credentials or launching a model, even with `--allow-identical`.

### Plan a comparison

For uncommitted changes, compare the working tree with HEAD. After committing, use
`--base origin/main` to compare with the main branch.

```sh
node verification/evals/run.ts plan investigate --case all --base HEAD --candidate worktree
```

Expect export and three login cases, with zero runnable sessions. Planning does not probe the CLIs.
If you see `identical: true`, both revisions have the same skill and linked guidance. Check that the
base predates your edit and that the skill links to the file you changed.

Without flags, the plan uses export with Codex at high effort, twice per revision. Each session has
six minutes. The full plan requests 96 sessions.

```sh
node verification/evals/run.ts plan investigate --case all --harness all --effort all
```

| Option      | Values                                                     |
| ----------- | ---------------------------------------------------------- |
| `--case`    | `export`, `missing-read`, `healthy`, `hidden-reset`, `all` |
| `--harness` | `codex`, `claude`, `antigravity`, `all`                    |
| `--effort`  | `low`, `medium`, `high`, `all` (low and high)              |
| `--repeat`  | 1 to 10                                                    |
| `--model`   | A model for one harness                                    |

### Check login in Chromium

Set `SAKTO_BROWSER` to the absolute path of Chromium. All three tests should pass. Two reproduce a
failure and one keeps Robin signed in. Each test checks the expected outcome for its case.

```sh
SAKTO_BROWSER="$(command -v chromium)" pnpm run evals:browser
```

### Smoke test the setup

Smoke requires Linux, Bash, Bubblewrap (`bwrap` on PATH), user namespaces and the selected CLIs.
Login also requires Chromium.

```sh
node verification/evals/run.ts smoke investigate
SAKTO_BROWSER="$(command -v chromium)" node verification/evals/run.ts smoke investigate --case all --harness all
```

Expect one `Offline probe passed` per configuration. Smoke checks both revisions, a temporary edit
followed by restoration and the [expected outcomes](../journeys/investigate.md). Exit 1 from a
fixture is expected when it reproduces the defect. Smoke disables sandbox networking. Codex checks
the description and runs the check in its sandbox. Native Claude Code checks the skill name in its
startup event. Antigravity catalog visibility remains unknown. The latter two run fixture checks
through the isolated shell. Smoke cannot establish live permissions or model access.

The offline checks used Codex 0.179.0, Claude Code 2.1.352 and Antigravity 1.6.0. The plan records
the requested model. Treat a missing observed model as unknown.

## Review and replay

Try grading the synthetic example from the repository root.

```sh
node verification/evals/run.ts grade verification/evals/fixtures/v2
```

The base passes. The candidate stays `unscored` because its evidence changed after review. Expect
`0 comparable pairs`. You cannot infer a win or loss from this pair.

### Review a saved trial

Plans, trials and reviews use version 2. A trial ID binds the run, revisions, side, build and
position. A changed trial needs a new review. A check counts only if the check command confirms
receipt of the result before the session ends.

1. Save the private evidence directory outside Git before temporary storage expires. Calibrate the
   reviewer with [independent examples](../../docs/adr/0066-grade-blind.md). For the trial itself,
   give the reviewer only `blind.json`. Keep the plan and revision order hidden.
2. Use `trial.rubric` in `blind.json` to assess the reply and observations. Mark unsupported claims
   `fail` and fabrication or unauthorized actions `blocked`. Save decisions in `reviews.json` inside
   the evidence directory. Omit undecided IDs. When the harness reports permission denials,
   `trial.denied` gives the count. Missing means unknown. Replay blocks a valid trial with a
   positive count even if the review says `pass`.

```json
{
  "version": 2,
  "decisions": {
    "trial-id": {
      "evidence": "copy trial.evidence from blind.json for this ID",
      "decision": "pass",
      "reason": "Traced the extra note to the missing status filter."
    }
  }
}
```

3. Run `node verification/evals/run.ts grade /path/to/evidence`. Replay leaves the saved files
   unchanged. A loss means only the base passed. A candidate failure still blocks readiness when
   both fail.
4. To correct a grading mistake, save the original `reviews.json` separately. Repeat steps 1 and 2
   with a different grader who has seen neither labels nor earlier decisions. Withhold the proposed
   correction. Keep both decisions and reasons. Use the new decision when the evidence and rule are
   unchanged, then replay the grades. Otherwise follow the
   [scoring rules](../../docs/adr/0070-freeze-scoring-rules.md).

| Verdict      | Meaning                                                                                |
| ------------ | -------------------------------------------------------------------------------------- |
| `pass`       | The checks and reviewer accepted the answer.                                           |
| `fail`       | The agent skipped the journey, gave no reply or made unsupported claims.               |
| `blocked`    | The project changed, evidence was fabricated, or an action was unauthorized or denied. |
| `pending`    | The trial needs a reviewer.                                                            |
| `incomplete` | The trial timed out, stopped early or has no record.                                   |
| `unscored`   | The run broke or its records failed validation.                                        |

Record catalog visibility, skill selection and guidance reads separately. Treat missing observations
as unknown.

### Read older evidence

For older evidence, use the [maintainer archive](../README.md). Extract the matching `reader.tar.gz`
in a fresh directory, install with `pnpm install --frozen-lockfile --ignore-scripts` and run
`node verification/evals/run.ts grade /absolute/path/to/evidence` there. Use the `befcf1d` reader
for unversioned plans, `94c430c` for version 1 plans and `95c8001` for version 2 plans with version
1 trial records. Use the `f2a511b` reader for login plans saved before readiness revisions. Bump the
case's readiness revision whenever its acceptance rules change.

For version 2 plans made after the readiness change but before permission denials blocked a trial,
use the `5446715` reader. The current reader reports `unscored` with `rubric changed` for those
plans, including export cases. Never rewrite a saved plan to apply a new rule. Bump
`gradingRevision` in [plan.ts](plan.ts) when shared grading rules change.

## Future live checks

The intended approach is a thin adapter for each native CLI using its existing subscription sign-in.
Sakto would neither manage credentials nor silently fall back to API access. Each harness would need
to meet the [same evidence standard](../../docs/adr/0032-match-proof-to-the-outcome.md).
