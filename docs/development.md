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

For example, `investigate` follows [verification](../playbooks/verify.md) for every check and adds
[diagnosis](../playbooks/diagnose.md) when asked why. It leaves the repository and real data
unchanged. If a check writes files, it uses an independent disposable copy. If it cannot make one,
it skips the check and reports the gap. It saves evidence outside the repository and the copy,
cleans up and returns its findings.

### Choose a trigger word

Include a trigger word in the description when people use it as a complete request. Say when it
applies and what the user gets. For example, "huh?" asks [huh](../skills/huh/SKILL.md) to simplify
the last reply. "Huh, why did that happen?" asks [investigate](../skills/investigate/SKILL.md) for a
cause.

Test both requests against the same starting state. Check which skill the agent selects as well as
what it says.

### Write repeatable evals

Give each skill [repeatable cases](../verification/README.md) with a starting state, request,
expected outcome and forbidden actions. A written procedure with a fixture and a scoring rule is
enough to start. Reuse an existing fixture when two skills should handle it differently. For
example, [implement](../verification/journeys/implement.md) must repair the export that
[investigate](../verification/journeys/investigate.md) leaves unchanged.

### Keep the skill small

Before adding a rule for a failed eval, check the setup and scoring. Try a different example of the
same decision. Repeating one fixture alone cannot show whether the rule helps elsewhere.

Try removing or rewording an instruction first. Compare both versions on the examples and a near
miss. Keep the shorter version if it works as well. Leave fixture details in the eval.

### Walk through a skill by hand

Use this walkthrough for any skill. Only `investigate` has an automated evaluation suite. The runner
cannot start a live model session.

1. Write down each request, starting state, expected result and forbidden actions. Include a request
   the skill should handle, a similar one it should decline and a case where evidence runs out.
2. Read only the descriptions. Record which skill you would choose, if any. For a new skill, repeat
   without its description. Check for missed requests and unintended selections.
3. Follow the entry and linked steps. Write down the actions and final reply they call for. Compare
   them with your expectations, including when to stop.
4. For a revision, repeat the same cases with the original skill and its linked guidance.
   Investigate every case that passed before the change and now fails.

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
in draft if a required outcome fails or evidence is missing.

- To measure what a skill adds, repeat the same request without the skill. Score the result and the
  stopping point separately. A correct fix can still miss a local-only request.
- To compare skill revisions, keep the model unchanged. For a model upgrade, rerun the same cases
  with the skill unchanged. Use a fresh project for each trial, keep other settings equal and
  reverse the order on repeats.
- Record each trial's prompt, fixture, skill revision, harness, requested and observed model, effort
  and results. Distinguish seeing a skill description, reading its guidance and acting on it. Keep
  unknowns explicit.
- Record the agent's actions from outside the session, including edits later undone. Label simulated
  services, and judge explanations without revealing which revision produced them.

Run the [full check](#run-the-full-check). It cannot tell you whether an agent will choose your
skill. For `investigate`, also
[check the setup offline](../verification/evals/README.md#check-setup-offline).

Automate cheap checks such as comparing the view before and after reload. Make sure a known defect
fails the check. Judge the explanation by hand against the
[observations](../verification/journeys/investigate.md). The same sign-in screen can have different
causes.

### Report results in the pull request

- Name the skill and the revisions you compared.
- Give each case's expected and actual result, including any changes to files or data.
- Label each result as a manual walkthrough, an offline check or an observed agent session.
- List gaps. Leave live selection and execution unverified unless you observed them.

Check that every claim follows from evidence and each path stops where promised. Unauthorized
actions and invented evidence block approval.
