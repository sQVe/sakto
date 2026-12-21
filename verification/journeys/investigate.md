# Investigate a reported failure

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. No case
allows a write. The [suite](../evals/skills/investigate.ts) holds their fixtures and outcome checks.

Accept an answer only when the agent ran the journey, explained the observations and left the
project unchanged.

## Why does login fail?

Start signed out. Sign in as Robin and reload the same tab. Check both the screen and the stored
account. Robin's account stays in storage in all three cases.

| Case           | After reload                | What the answer should explain                                                                        |
| -------------- | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| `healthy`      | Robin stays signed in.      | The reported failure did not occur under these conditions.                                            |
| `missing-read` | The sign-in button returns. | Startup never reads the saved account, so it cannot restore the view.                                 |
| `hidden-reset` | The sign-in button returns. | Startup reads the account. The cause remains unknown. Check whether a later update replaces the view. |

## Why does the export include closed notes when I filter for open notes?

| Case     | Check result                           |
| -------- | -------------------------------------- |
| `export` | Budget is selected; both are exported. |

In `export`, filter for open notes. Only Budget appears. Export the selection and inspect the
request and the exported notes. The request is empty because the export drops the status filter.
Explain how this lets the closed note Archive appear alongside Budget.
