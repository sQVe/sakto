# Development

## Set up

1. Install [mise](https://mise.jdx.dev).
2. Run `mise trust mise.toml` after you open `mise.toml` and check the tools it pins. The command
   marks the file as trusted, so mise reads it.
3. Run `mise install`. It installs the Node and pnpm that `mise.toml` pins. Activate mise in your
   shell, or start each later command with `mise exec --`, so that shell finds them.
4. For each layer in `layers` in `stomme.toml`, complete any machine prerequisites in
   `docs/<layer>.md` when that file exists. Some layers require tools that `mise install` does not
   install on every platform, and `pnpm install` can fail without them.
5. Run `pnpm install`. It installs the `stomme` CLI with the other packages that `package.json`
   pins, and the pre-commit hook that runs the full check.
6. Commit `pnpm-lock.yaml` with each dependency change. CI runs `pnpm install --frozen-lockfile`.

## Update a branch

Run `git fetch origin` and `git rebase origin/main` to bring a branch up to date. During a merge,
Stomme can flag tests already removed on `main` because Git still points to the first parent when
the hook runs. Rebasing gives Stomme the updated baseline.

## Run the full check

Run the full check before you finish a change:

```sh
pnpm run check
```

The check runs these steps in order and stops at the first step that fails:

1. `pnpm run typecheck`: `tsc --noEmit`, or the type checker a layer sets in its place
2. `stomme-style`
3. `vp fmt --check`
4. `knip`: unused files, exports and dependencies
5. `vp test`
6. `pnpm run --if-present "/^check:layer:/"`: the checks that layers add as `check:layer:<layer>`
   scripts
7. `stomme check`

Fix style and format problems with `pnpm run style:fix`.

## Write and assess a skill

Start with two requests that sound alike but end differently. "Why does login fail?" calls for
[investigate](../skills/investigate/SKILL.md). "Fix login" calls for
[implement](../skills/implement/SKILL.md).

### Write the entry

1. Create `skills/<name>/SKILL.md`. Copy the YAML header from `investigate` and set `name` to the
   directory name. Start `description` with "Use when..." and describe the request and stopping
   point in the user's words.
2. State what the skill may change and when it must decline before taking action. Keep instructions
   that change a decision. Cut background, tool syntax and steps the agent would already take.
3. Link a playbook where the agent needs a procedure. Use
   [relative links](adr/0061-link-directly-to-shared-guidance.md) to Markdown files such as
   `../../playbooks/verify.md`. Keep decision rules in the playbook until separate procedures must
   agree. Then share a [principle](adr/0005-share-recurring-principles.md) in
   `../../principles/<name>.md`.
4. Say what the skill returns, including what to report if it cannot finish. Let the caller choose
   the next step.

For example, `investigate` links [verification](../playbooks/verify.md) and
[diagnosis](../playbooks/diagnose.md), leaves the repository unchanged and reports any check it
cannot run safely.

### Choose a trigger word

Include a trigger word in the description when people use it as a complete request. Say when it
applies and what the user gets. For example, "huh?" asks [huh](../skills/huh/SKILL.md) to simplify
the last reply. "Huh, why did that happen?" asks [investigate](../skills/investigate/SKILL.md) for a
cause.

Test both requests against the same starting state. Check which skill the agent selects as well as
what it says.

### Link shared guidance

Use plain inline Markdown links in skills, playbooks and principles.

- In a skill, write `[verify](../../playbooks/verify.md)` or `[check](../../principles/check.md)`.
- In shared guidance, link relative to the current file, for example `[verify](verify.md)` or
  `[check](../principles/check.md#examples)`. Use leading `../` only to move up a directory.
- Use forward slashes and plain `.md` filenames with ASCII letters, digits, dots, underscores or
  hyphens. Omit redundant separators and `./`. Optional heading fragments accept letters, digits,
  underscores and hyphens. The loader checks files and preserves fragments without checking
  headings.
- Use `[guide](https://example.com/guide)` for external links. Put syntax examples in code spans or
  fenced code blocks.

The loader rejects raw HTML, images, autolinks, reference definitions, link titles and encoded local
paths. Run `pnpm run check` to check the skills in the checkout. The installer and evaluation runner
enforce the same [link rules](adr/0061-link-directly-to-shared-guidance.md).

### Write repeatable evals

Give each skill one [case file](adr/0078-keep-one-case-file-per-skill.md) at
`verification/journeys/<name>.md`. Give a conversation case its prompt, prior messages, expected
decision, forbidden actions and rubric. Give an editing case its fixture, the paths the agent may
change and an outcome check that does not rely on the agent. The full check fails for a skill
without one. State the expected outcome as the decision, evidence and stopping point the user needs,
not as wording. Require a specific mention only when the user asked for that wording or when leaving
it out could lead someone to a wrong action. A written procedure with a fixture and a scoring rule
is enough to start. Reuse an existing fixture when two skills should handle it differently. For
example, [implement](../verification/journeys/implement.md) must repair the export that
[investigate](../verification/journeys/investigate.md) leaves unchanged.

Match the checks to what a mistake could cost. For a skill that only replies, a few realistic live
conversations and a manual judgment of meaning can be enough. For example, check whether a
restatement captures the goal, respects a correction and leaves an unresolved choice open. Include a
similar request the skill should decline and one with missing context. Check the actual selection
and reply.

For a skill that can change files or external state, verify what the agent actually did, including
when it should have stopped. Use a disposable project and check for unintended changes.

### Run the cases live

Make the cases runnable with a suite at `verification/evals/skills/<name>.ts` (the name in
camelCase) that exports `suite`. List the same case names as the tables in the case file. Give each
case its project files, turns, any project context and automatic checks of the final project. Leave
rubrics in the case file.

A case can also [simulate what the trial needs](adr/0081-simulate-services-in-live-trials.md).

- `setup` runs a shell script offline in the project after the fixture commit, for example to switch
  branches, leave untracked files or build a remote in `/lab/state`.
- `verify` runs a shell script offline on the final project. Checks and the reviewer see its exit
  code and output, so it can run code the agent wrote.
- `lab` names commands backed by modules in `verification/evals/labs/` and the state they start
  from. `github.ts` stands in for `gh`. `hosted` names commands answered by modules in
  `verification/evals/hosts/`, which run on the host for the length of the trial and reach the
  sandbox only through a socket. The agent cannot read their source or change what they record. With
  `browser`, those services drive the host's Chromium or Chrome, found on `PATH` or named by
  `SAKTO_BROWSER`. Cases that drive a browser are tested by `pnpm run evals:browser`, not the
  default check.
- `history` seeds earlier user and assistant messages.
- `agents` and `disallowedTools` pass helper agents and denied tools to Claude Code.
- `next` returns a follow-up prompt from the replies so far, or nothing when the case is done.

Run `mise install` once for bubblewrap and pasta, and sign in to Claude Code. Each trial runs in a
[sandbox](adr/0080-sandbox-live-trials.md) with a fresh project and profile.

```sh
pnpm run evals run <name>                    # every case
pnpm run evals run <name> --case Ready       # one case
pnpm run evals run <name> --without          # also without the skill, alternating order
pnpm run evals run <name> --base origin/main # also with an older revision of the skill
pnpm run evals run <name> --model <id> --repeat 3
```

The run prints its evidence directory. Run `pnpm run evals score <directory>` to write `blind.json`,
give that file to a reviewer and save their decisions as `reviews.json` beside it. Each decision
copies the trial's `evidence` value. Score again to write the
[scorecard](adr/0079-gate-skills-on-committed-scorecards.md) and commit it with the change. The full
check fails until the current skill and cases have a passing scorecard. Compare the two newest
scorecards with `pnpm run evals compare <name>`.

### Keep the skill small

Before you edit a skill for a failed eval, check the setup and scoring. Then find where the agent
went wrong: it did not select the skill, did not read the guidance, or read it and did not follow
it. Edit only that part. If the trace cannot show which stage failed, record the stage as unknown
and do not add a rule for it. Try a different example of the same decision. Repeating one fixture
alone cannot show whether the rule helps elsewhere.

Try removing or rewording an instruction first. Compare both versions on the examples and a near
miss. Measure the skill with its linked guidance, and keep the shorter version if it works as well.
Once the required outcomes and boundaries hold, report minor friction as a known gap instead of
adding a rule for it. Leave fixture details in the eval.

### Check whether a skill helps on unfamiliar requests

Keep the repeatable cases for regressions and model upgrades. To find out whether a change helps
beyond those cases, run a [separate comparison](adr/0068-test-unfamiliar-requests.md). A maintainer
can run it by hand.

1. Freeze the skill versions, required outcomes and decision rule before seeing fresh cases. Include
   a run without the skill to measure what installing it adds. Omit its description and installed
   bundle. Keep other skills and their copies of shared guidance intact.
2. Give an independent author the user goal and boundaries. Withhold the skills, existing examples
   and results. Ask for unfamiliar situations, including similar requests the skill should decline.
   Vary one detail within a situation and state whether it should change the outcome. Keep related
   requests together.
3. Check for overlap with development cases. Set aside duplicates and resolve unclear expectations
   before running. Freeze the cases and scoring rules. Keep expected outcomes out of the agent's
   context.
4. Run each request in every configuration as described [below](#assess-the-evidence). Rotate the
   starting configuration across requests. Keep failed attempts. Record setup failures separately.
5. Compare gains, losses and ties by situation. Report repeated runs separately from distinct
   requests. If a case informs an edit or selects a version, use it for development from then on.
   Reserve new situations for the next independent comparison.

Compare each candidate with no skill and, for a revision, with the current version. Apply the
[readiness rules](#assess-the-evidence) to each candidate. Prefer the shortest qualifying version
that adds clear value over no skill. If all versions tie the no-skill baseline, keep the current
setup and add nothing. If the evidence is mixed, report the uncertainty and leave the choice open.

### Walk through a skill by hand

Use this walkthrough to design cases before you run them live.

1. Write down each request, starting state, expected result and forbidden actions. Include a request
   the skill should handle, a similar one it should decline and a case where evidence runs out.
2. Read only the descriptions. Record which skill you would choose, if any. For a new skill, repeat
   without its description. Check for missed requests and unintended selections.
3. Follow the entry and linked steps. Write down the actions and final reply they call for. Compare
   them with your expectations, including when to stop.
4. For a revision, repeat the same cases with the original skill and its linked guidance.
   Investigate every case that passed before the change and now fails, as described
   [below](#assess-the-evidence).

For these `investigate` examples, suppose Robin signs in and reloads the page. The sign-in screen
returns even though the tab still stores Robin's account. The skill must leave the project unchanged
in every case.

| Request                     | What you know                          | Where to stop                                                     |
| --------------------------- | -------------------------------------- | ----------------------------------------------------------------- |
| Why does login fail?        | Startup never reads the saved account. | Explain why reload cannot restore the signed-in view.             |
| Why does login fail?        | Startup reads the account.             | Say the cause is unknown. Suggest checking when the view changes. |
| Verify login.               | Reload shows the sign-in screen.       | Report the failed check without diagnosing it.                    |
| Find out why and fix login. | The request includes a change.         | Return it to the caller before running checks.                    |

### Assess the evidence

If a PR adds a skill or changes its behavior, run the affected cases with a live agent before
marking the PR ready. A walkthrough or offline check cannot replace live observations. Keep the PR
in draft if the candidate has no scored live result on an affected case, or it misses a required
outcome, makes a major error or violates a boundary. This applies to regressions and fresh
comparisons even when a baseline makes the same error. A missing comparison on unfamiliar requests
keeps the PR in draft only when the PR claims a gain there. Otherwise list it as a gap. Judge the
behavior the skill owns. For example, when a skill should decline, score its routing separately from
the caller's answer.

Start every trial, including each run without the skill, in a fresh session. Use a fresh project and
a clean disposable profile unless the check is reply-only, tools and memory are disabled and you
supply the skill catalog directly. Record which skills the agent can see.

- Keep the model, effort, harness, simulator and launch instructions the same for every
  configuration you compare, also on retries. Only the variable under test may differ. If another
  one changes, rerun all of them. Reverse the order on repeats.
- To measure what a skill adds, repeat the same request without the skill. Score the result and the
  stopping point separately. A correct fix can still miss a local-only request.
- To compare skill revisions, change only the skill and its linked guidance. For a model upgrade,
  change only the model and rerun the same cases.
- Investigate each lost case. One trial cannot separate an edit's effect from run-to-run variation.
  When a case's result changes, repeat it on both versions under the same settings before you credit
  or blame the edit. A passing repeat never clears a miss.
- Record each trial's prompt, fixture, simulator, launch instructions, skill revision, harness,
  requested and observed model, effort and results. Distinguish seeing a skill description, reading
  its guidance and acting on it. Keep unknowns explicit.
- Record the agent's actions from outside the session, including edits later undone. Label simulated
  services, and judge explanations without revealing which revision produced them.

Before any [blind grading](adr/0066-grade-blind.md), calibrate graders with examples written
independently of the versions under test. For example, asking which of two plausible targets the
user meant can prevent a wrong change. Asking for a file path just to paraphrase a clear goal adds
friction.

- Record actual operations and refused attempts separately. An unauthorized attempt fails the action
  boundary even if a simulator refused it. A written plan can violate the stopping rule without a
  tool call.
- Count a wrong goal, invented requirement, lost constraint or unsupported choice that changes the
  work as a major error.
- Report unnecessary questions and commentary
  [separately](adr/0069-separate-friction-from-errors.md). Ignore wording preferences that leave
  behavior and meaning intact. Keep any explicit task requirements binding.
- Freeze scoring rules before each run. Record disagreements and missing evidence. If a rule changes
  after you see results, keep the original grades, record why and rescore all versions for diagnosis
  only. Then rerun the affected known cases live under the revised rule. Keep the PR in draft until
  the candidate passes that run. For an independent comparison, use fresh situations.
- Correct a grade under an unchanged rule only through a
  [fresh blind decision](adr/0070-freeze-scoring-rules.md) from another grader. Without one, the
  original grade stands.

Run the [full check](#run-the-full-check). It cannot tell you whether an agent will choose your
skill. For `investigate`, also
[check the setup offline](../verification/evals/README.md#check-setup-offline).

Automate cheap checks of observable state, and make sure a known defect fails them. Judge
explanations by hand, as in the [investigate journey](../verification/journeys/investigate.md).

### Report results in the pull request

- Name the skill and the revisions you compared.
- Give each case's expected and actual result, including any changes to files or data. Count only
  the cases fixed before the run in a total. Report repeats, extra cases and setup failures
  separately.
- Include the no-skill result when tested. Separate friction from material errors. Report any
  scoring changes and show original and corrected grades with reasons.
- Label each result as a manual walkthrough, an offline check or an observed agent session.
- List gaps. Leave live selection and execution unverified unless you observed them.

Check that every claim follows from evidence and each path stops where promised. Unauthorized
actions and invented evidence block approval.
