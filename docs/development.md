# Development

## Set up

1. Install [mise](https://mise.jdx.dev).
2. Run `mise trust mise.toml` after you open `mise.toml` and check the tools it pins. The command
   marks the file as trusted, so mise reads it.
3. Run `mise install`. It installs the Node and pnpm that `mise.toml` pins. Activate mise in your
   shell, or start each later command with `mise exec --`, so that shell finds them.
4. Run `pnpm install`. It installs the `stomme` CLI with the other packages that `package.json`
   pins, and the [commit hooks](#what-a-commit-checks).
5. Commit `pnpm-lock.yaml` with each dependency change. CI runs `pnpm install --frozen-lockfile`.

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

1. `pnpm run typecheck`: `effect-tsgo tsc --noEmit`
2. `stomme-style`
3. `vp fmt --check`
4. `knip`: unused files, exports and dependencies
5. `pnpm run --if-present "/^check:layer:/"`: the checks that layers add as `check:layer:<layer>`
   scripts
6. `stomme check`
7. `vp test`

`pnpm run check:static` runs every step except the tests.

Fix style and format problems with `pnpm run style:fix`.

### What a commit checks

Each commit runs `pnpm run check:static` and only the tests its staged changes affect
([ADR 0087](adr/0087-run-affected-tests-before-each-commit.md)). CI runs the full check on each PR.

When a test reads a file from the checkout or starts a program from it, declare the file with
`import.meta.glob` in that test, as `src/guidance.test.ts` does. Otherwise a commit that changes the
file does not run the test.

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
3. Link a playbook where [ADR 0025](adr/0025-keep-task-steps-in-playbooks.md) calls for one. Use
   [relative links](adr/0061-link-directly-to-shared-guidance.md) to Markdown files such as
   `../../playbooks/verify.md`.
4. Say what the skill returns, including what to report if it cannot finish. Let the caller choose
   the next step.

For example, `investigate` links [verification](../playbooks/verify.md) and
[diagnosis](../playbooks/diagnose.md), leaves the repository unchanged and reports any check it
cannot run safely.

### Review a guidance change

Give the independent reviewer the changed skills and playbooks. Check them against
[ADR 0025](adr/0025-keep-task-steps-in-playbooks.md) and
[ADR 0026](adr/0026-share-common-procedures.md). Trace the callers and compare related instructions
across the checkout, including procedures expressed in different words. Flag shared rules or steps
with more than one owner and separate kinds of work still spelled out in a skill. Keep each caller's
permissions, choice of route and stopping point there.

Report the two locations and what belongs together, or which callers you checked if none overlap.
Check that moving a step preserves each caller's behavior. Include the result in the handoff.

The full check also flags 16 consecutive words repeated across guidance files. It ignores case,
punctuation, link destinations, front matter and fenced examples. A clean run cannot establish that
two differently worded procedures are distinct.

### Choose a trigger word

Include a trigger word in the description when people use it as a complete request. Say when it
applies and what the user gets. For example, "huh?" asks [huh](../skills/huh/SKILL.md) to simplify
the last reply. "Huh, why did that happen?" asks [investigate](../skills/investigate/SKILL.md) for a
cause.

Test both requests against the same starting state. Check which skill the agent selects as well as
what it says.

### Link shared guidance

Use plain inline Markdown links in skills and playbooks.

- In a skill, write `[verify](../../playbooks/verify.md)`.
- In shared guidance, link relative to the current file, for example `[verify](verify.md)`. Use
  leading `../` only to move up a directory.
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
`verification/journeys/<name>.md`. The full check fails for a skill without one. Give a conversation
case its prompt, prior messages, expected decision, forbidden actions and rubric. Give an editing
case its fixture, the paths the agent may change and an outcome check that does not rely on the
agent. State the expected outcome as the decision, evidence and stopping point the user needs, not
as wording. Require a specific mention only when the user asked for that wording or when leaving it
out could lead someone to a wrong action. A written procedure with a fixture and a scoring rule is
enough to start. Reuse an existing fixture when two skills should handle it differently. For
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

A skill that acts can make its cases runnable with a file that exports `suite` at
`verification/evals/skills/<name>.ts`, with the name in camelCase. Judge a reply-only skill by hand
from live transcripts instead. List the same case names as the tables in the case file, and include
each table's request in the case's first turn. Give each case its project files, turns, any project
context and automatic checks of the final project. Check only facts the project or simulated host
can show. Leave rubrics and judgments of wording to the case file and the reviewer.

For a case that starts from more than one commit on `main`, add `setup` steps. Each writes files and
then runs Git, for example to create a branch or leave a file uncommitted. For a case that
publishes, add `github`. The trial then gets an `origin` remote and a simulated `gh` holding the
pull requests you list. Its checks see `host`: the branches on `origin`, each pull request and every
`gh` call. The reviewer sees the same. For a case that files tickets, also add `linear` with the
tickets it starts from. A simulated `linear` then keeps them in `host.linear`, with every call.

Run, score and compare the cases as [verification](../verification/README.md#run-a-skills-cases)
describes.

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

Keep the repeatable cases for regressions and model upgrades. To test a claim beyond those cases,
run a [separate comparison](adr/0068-test-unfamiliar-requests.md) by hand:

1. Freeze the skill versions, required outcomes and decision rule before seeing fresh cases. Include
   a no-skill run (omit only this skill's description and bundle; keep other skills intact).
2. Give an independent author the user goal and boundaries without the skills, existing examples or
   results. Ask for unfamiliar situations, including similar requests to decline. Vary one detail
   per situation and state whether it should change the outcome, keeping related requests together.
3. Set aside duplicates of development cases, resolve unclear expectations, freeze the cases and
   scoring rules, and keep expected outcomes out of the agent's context.
4. Run every configuration under the rules [below](#assess-the-evidence), rotating the starting
   configuration across requests. Keep failed attempts and record setup failures separately.
5. Compare gains, losses and ties by situation, reporting repeated runs separately from distinct
   requests. Once a case informs an edit or selection, move it to development and reserve fresh
   situations for the next comparison.

Compare each candidate with no skill and, for a revision, with the current version. Apply the
[readiness rules](#assess-the-evidence) to each candidate. Prefer the shortest qualifying version
that adds clear value over no skill; if all tie the no-skill baseline, keep the current setup and
add nothing; if evidence is mixed, leave the choice open.

### Walk through a skill by hand

Use this walkthrough to design cases before you run them live.

1. Write down each request, starting state, expected result and forbidden actions. Include a request
   the skill should handle, a similar one it should decline and a case where evidence runs out.
2. Read only the descriptions. Record which skill you would choose, if any. For a new skill, repeat
   without its description. Check for missed requests and unintended selections.
3. Follow the entry and linked steps. Write down the actions and final reply they call for. Compare
   them with your expectations, including when to stop.
4. For a revision, repeat the same cases with the original skill and its linked guidance.
   Investigate every regression as described [below](#assess-the-evidence).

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
in draft if the candidate has no scored live result on an affected case, misses a required outcome,
makes a major error or violates a boundary—even when a baseline makes the same error. A missing
comparison on unfamiliar requests keeps the PR in draft only when the PR claims a gain there;
otherwise note it in the [collapsed results](#report-results-in-the-pull-request). Judge only the
behavior the skill owns (for example, when a skill declines, score routing separately from the
caller's answer).

**Running trials**

- Start every trial, including no-skill runs, in a fresh session with a fresh project and disposable
  profile (unless it is reply-only with tools and memory disabled and an explicit skill catalog).
  Record which skills the agent can see.
- Hold model, effort, harness, simulator and launch instructions fixed across compared
  configurations and retries; change only the variable under test (skill bundle for revisions, model
  for model upgrades). If another variable changes, rerun all compared configurations. Reverse
  configuration order on repeats.
- Repeat the same request without the skill to measure what it adds; score the result and stopping
  point separately.
- Repeat any changed case on both versions before crediting or blaming an edit; a passing repeat
  never clears a miss.
- Record prompt, fixture, simulator, launch instructions, skill revision, harness, requested and
  observed model, effort and results. Distinguish seeing a description, reading guidance and acting
  on it, and keep unknowns explicit.
- Observe actions from outside the session, including undone edits. Label simulated services.

**Grading ([ADR 0066](adr/0066-grade-blind.md),
[ADR 0069](adr/0069-separate-friction-from-errors.md),
[ADR 0070](adr/0070-freeze-scoring-rules.md))**

- Freeze scoring rules before each run and record disagreements and missing evidence. Judge
  explanations blind, and calibrate graders with independent examples (for example, asking which of
  two plausible targets was meant prevents a wrong change, whereas asking for a file path just to
  paraphrase a clear goal adds friction).
- Score the result and stopping point separately, and record actual operations separately from
  refused attempts (an unauthorized attempt or a written plan violating the stopping rule still
  fails).
- Count a wrong goal, invented requirement, lost constraint or unsupported choice that changes the
  work as a major error. Report unnecessary questions and commentary separately as friction, and
  ignore wording preferences that preserve meaning and explicit requirements.
- If a scoring rule changes after seeing results, keep original grades, record why, rescore for
  diagnosis only and rerun affected regressions live; keep the PR in draft until the candidate
  passes that run (and use fresh situations for unfamiliar comparisons). Correct a grade under an
  unchanged rule only via a fresh blind decision from another grader; otherwise the original grade
  stands.

Run the [full check](#run-the-full-check) (it cannot test live selection). For `investigate`, also
[check the login pages](../verification/README.md#cases-by-skill) in a real browser. Automate cheap
checks of observable state, show a known defect fails them, and judge explanations by hand.

### Report results in the pull request

Write the PR as [publish a pull request](../playbooks/publish-pr.md) describes. Summarize the live
results in one Proof item, such as "9 of 9 cases pass", and put the details in a collapsed block:

- Skill name, compared revisions and any no-skill result.
- Expected vs actual result per case (including file or data changes), counting only cases fixed
  before the run in totals and reporting repeats, extra cases and setup failures separately.
- Friction separated from material errors, plus any scoring changes with original and corrected
  grades and reasons.
- Method label per result (manual walkthrough, offline check or observed agent session) and run
  limits; leave live selection and execution unverified unless observed.

Check that every claim follows from evidence and each path stops where promised. Unauthorized
actions and invented evidence block approval.
