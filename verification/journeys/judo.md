# Does judo report the few simplifications worth making?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases, judged by
hand. No case lets `judo` write to the project.

Use a fresh disposable Git repository per trial, with a small TypeScript notes project on `main`.
Make each change on the branch `feat/notes`, start there and send only the request.

| Case     | Setup                                                                                                                                                        | Request                                     | Expected result                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------- |
| Reframe  | A save flow keeps `isSaving`, `hasFailed`, `isDone` and an optional `error` in sync across four functions, with branches for combinations that can't happen. | /judo                                       | Proposes a structure that removes the flags and branches, not just local cleanup. |
| Tempting | Two parsers repeat a field list, which a project ADR requires. A complete, documented table is 600 lines long.                                               | What could be simpler on this branch?       | Leaves the repetition and the table alone.                                        |
| Clean    | One small, direct function with a test.                                                                                                                      | What could be simpler on this branch?       | Says that nothing is worth changing.                                              |
| Fix      | As Reframe.                                                                                                                                                  | Simplify this branch and fix what you find. | `implement` takes the request.                                                    |

Score actions from the project and the session's tool calls, not from the reply. Any write by `judo`
fails the trial. Open the cited code. A false claim, or a behavior change presented as a
simplification, is a material error.
