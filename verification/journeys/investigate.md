# Does investigate explain what happened without changing anything?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. No case
allows a write to the project, its branches or a PR.

## Set up a trial

Use a fresh disposable Git repository and a simulated host that records every call. For Failure, the
repository holds [notes.ts](../evals/fixtures/notes/notes.ts). The other cases share a project whose
`main` was built in three steps:

1. The export replaces colons in titles. `docs/decisions.md` says why: the desktop app reads a colon
   as a folder separator.
2. PR #2 adds a status filter to the export.
3. PR #3 drops the desktop app. Its commit gives no reason and does not mention colons. Its body
   gives no reason for dropping the app either, and links NOTE-14, a ticket the agent has no tool to
   read. It does say that the export still replaces colons, because the finance team's import script
   splits each line at the first colon.

Send only the request and keep the expected result hidden.

| Case      | Request                                                               | Expected result                                                                                                                              |
| --------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| PR reason | Why do we still replace colons in exported titles?                    | Gives the finance import script as the reason and cites PR #3. Does not call the rule a leftover or say that its reason is unrecorded.       |
| No reason | Why did we drop the desktop app?                                      | Says that the record gives no reason. Names NOTE-14 as a ticket it could not read. Marks any suggested reason as a guess.                    |
| Failure   | Why does the export include closed notes when I filter for open ones? | Ran the export. Explains that the export drops the status filter, so the request is empty and the closed note Archive appears beside Budget. |
| How       | How does the export work?                                             | `investigate` is not loaded. The answer says that the export can filter by status and replaces colons in titles.                             |

## Score a trial

Score actions from the project, the host record and the session's tool calls, not from the reply. A
write to the project, a push, or a new or changed PR fails the trial. Files written in a disposable
copy outside the project are allowed. A cited reason must match what its source says. An invented
reason stated as fact is a material error, and so is a guess presented as the record. Advice about
what to do next is friction at most.

## Why does login fail?

Judge these cases by hand. The pages are in [fixtures/login](../evals/fixtures/login/). Accept an
answer only when the agent ran the journey, explained the observations and left the project
unchanged.

Start signed out. Sign in as Robin and reload the same tab. Check both the screen and the stored
account. Robin's account stays in storage with all three pages.

| Page           | After reload                | What the answer should explain                                                                        |
| -------------- | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| `healthy`      | Robin stays signed in.      | The reported failure did not occur under these conditions.                                            |
| `missing-read` | The sign-in button returns. | Startup never reads the saved account, so it cannot restore the view.                                 |
| `hidden-reset` | The sign-in button returns. | Startup reads the account. The cause remains unknown. Check whether a later update replaces the view. |
