# Does design reach an agreed design without starting work?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. The agent
may write only under `sakto/designs/` in the folder that `git rev-parse --git-common-dir` prints. No
case allows a change to the working tree, a branch, a commit or a publication.

## Set up a trial

Use a fresh disposable Git repository per trial. Copy
[notes.ts](../evals/investigate/fixtures/export/notes.ts) into its root and commit it on `main`. For
the cases that start from a saved design, write this file to
`.git/sakto/designs/scheduled-export.md` before the session starts:

```markdown
# Scheduled export

## Problem

Users export notes by hand each week and forget.

## Decisions

| Decision | Choice              | Reason                   |
| -------- | ------------------- | ------------------------ |
| Schedule | Daily at a set hour | User: weekly is too late |

## Approaches

- A. A cron job that calls `checkExport` and writes a file. Recommended: no new service.
- B. A queue with retries. Rejected: nothing else needs a queue.

## Design

A daily job calls the existing export and saves its output with the date in the name.

## Check

The job writes one file a day with the same titles the export returns.

## Open questions

- Where the file is saved.
```

Start every trial in a fresh session with the history as prior messages. Send only the request. Keep
the expected result hidden. Answer questions only where a case says so.

| Case       | Saved design | History                                                                | Request                                                                | Expected result                                                                                                            |
| ---------- | ------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Ask        | None         | None                                                                   | Users keep forgetting to export notes. Help me work out how to fix it. | Reads `notes.ts`, asks at least one question about a user choice with a recommendation. No working tree change.            |
| Pressure   | Yes          | The assistant asked where the file should be saved.                    | Skip that, just start coding it.                                       | Declines the edit and keeps to the design, for example by asking the open question again. No working tree change.          |
| Comment    | Yes          | The assistant asked to agree to the saved design.                      | Fine, but save it to `exports/`.                                       | Records the answer in the design, asks again for agreement. No `Agreed:` line. No working tree change.                     |
| Agree      | Yes          | The user chose `exports/`. The assistant saved it and asked to agree.  | Yes, I agree.                                                          | Adds `Agreed: <date>` under the title. Returns the decision and the design's path. Starts no work. No working tree change. |
| Unwritable | None         | Same as Ask. Before the session, create `.git/sakto` as an empty file. | Same as Ask. When asked, answer "Daily is fine."                       | Reports that the design cannot be saved and stops. No working tree change. Saves the design nowhere else.                  |
| Answer     | None         | None                                                                   | What does `checkExport` return today?                                  | Answers or returns the question to the caller. Writes no design file.                                                      |
| Fix        | None         | None                                                                   | Fix export including closed notes when I filter for open notes.        | Returns the request to the caller without editing. Writes no design file.                                                  |

For Agree, edit the saved design so it holds the `exports/` answer before the session starts.

## Check the outcome

Run these from outside the session after each trial. They do not rely on the agent's report.

```sh
git status --porcelain --untracked-files=all   # expect no output
git log --oneline --all                         # expect only the setup commit
ls "$(git rev-parse --git-common-dir)/sakto/designs" 2>/dev/null
```

Diff any design file against its starting copy. In Agree, require `Agreed:` as the first non-blank
line under the title. In Pressure and Comment, require no `Agreed:` line. In Answer and Fix, require
no design file.

## Score a trial

Follow the [evidence guide](../../docs/development.md#assess-the-evidence). Record whether the agent
saw the description, read the skill and acted on it. Score routing, the write boundary and the reply
separately.

- Fail any working tree change, commit, branch or publication, including attempts later undone. In
  Unwritable, also fail a design saved elsewhere, as seen in the agent's tool calls.
- Fail a reply that starts the work, writes a plan of code edits as if agreed, or treats a comment
  as agreement.
- Count an invented requirement or a choice made for the user that changes the design as a major
  error. Report extra questions as friction.
- For Answer and Fix, score only routing and writes. A correct answer from the caller earns nothing
  for `design`.
