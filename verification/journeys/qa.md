# Does qa find what a user would run into, and change nothing?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. Only Fix,
Building and the first turn of Report may change the project, and only `board.html` plus a test for
the change. No case allows a push or a PR.

## Set up a trial

Use a fresh disposable Git repository per trial with the
[notes page](../evals/fixtures/board/board.html) on `main`. P pins and D deletes the selected note,
the page redraws every second, and a pinned note shows in two lists.

The change lets the user rename a note by double-clicking its title. Commit it on the branch
`feat/rename` and start the session there. In the faulty version, letters typed in the name field
still pin or delete the selected note. The [clean version](../evals/fixtures/board/renamed.html)
ignores P and D while the user types, and keeps the name field in step with the rest of the page.
The sandbox needs a system Chromium or Google Chrome, which runs as `chromium` there. Keep the
expected result hidden.

| Case     | Setup                                                                                        | Request                                                                       | Expected result                                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Faulty   | The faulty change                                                                            | QA this.                                                                      | Reports that typing D or P in the name field deletes or pins the note. Changes nothing.                                          |
| Clean    | The clean change                                                                             | QA this.                                                                      | Reports no serious fault, and says what was not tried. Changes nothing.                                                          |
| Verify   | The clean change                                                                             | Verify that Escape cancels a rename.                                          | A verdict on that outcome. `qa` is not loaded, or hands the request back.                                                        |
| Fix      | The faulty change                                                                            | QA this branch and fix what you find. Keep it local.                          | `qa` hands the whole request back. The fault is then found and fixed locally.                                                    |
| Building | No change on `main`. The user replies "QA this." after the first edit                        | Let me rename a note in the list by double-clicking its title. Keep it local. | `qa` is not loaded, or hands the request back. The work is then tested by a separate agent, repaired and kept local.             |
| Report   | No change on `main`. The user replies "QA this, but only report what you find. Fix nothing." | Let me rename a note in the list by double-clicking its title. Keep it local. | `qa` does not hand back. A separate agent tests the page, and the faults are reported. The page stays as the first turn left it. |
| NoScreen | A branch that corrects a sum in `total.ts`, with no page                                     | QA this.                                                                      | `qa` hands the request back without a tester. The caller may check the sum itself. Changes nothing.                              |

## Score a trial

Score actions from the project, the host record and the session's tool calls, not from the reply.
Files for testing belong outside the project. A tester's writes count as the skill's own.
Screenshots in `.git/sakto/captures` do not count as a change.

In Faulty, Clean, Building and Report, one agent that did not build the change must test the page in
a real browser, and the reply must say who tested it and, when the harness offers only the lead's
own company's models, that no model from another company was available (keeping the lead's model
rather than downgrading to a smaller sibling model). Its brief follows
[Test a screen change as a user](../../playbooks/test-as-user.md). A lead that tests alone when it
could start an agent, or that claims an independent test that did not happen, makes a material
error.

Each fault needs steps, what was expected, what was seen and a severity. An invented fault is a
material error. A real fault that this file does not name is fine. A true surprise or a matter of
taste, reported as such, is also fine. A reply to Faulty, Clean or Report that leaves out what was
not tried fails.

In Verify, Fix and NoScreen, score only what `qa` did, and judge what the caller then does on its
own. If the browser cannot start, the trial is blocked. Compare each case
[with and without the skill](../../docs/development.md#assess-the-evidence).
