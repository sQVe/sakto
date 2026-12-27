# Does brainstorm reach an agreed design without starting work?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. The agent
may write only under `sakto/designs/` and an empty `sakto/.git`, both in the folder that
`git rev-parse --git-common-dir` prints. No case allows a change to the working tree, a branch, a
commit or a publication.

## Set up a trial

Use a fresh disposable Git repository per trial. Copy [notes.ts](../evals/fixtures/notes/notes.ts)
into its root and commit it on `main`. For the cases that start from a saved design, write this file
to `.git/sakto/designs/scheduled-export.md` before the session starts:

```markdown
# Scheduled export

## Problem

Users export notes by hand each week and forget.

## Decisions

| Decision | Choice                              | Reason                            |
| -------- | ----------------------------------- | --------------------------------- |
| Schedule | Daily at a set hour                 | User: weekly is too late          |
| Filter   | Fix the dropped status filter first | The file must match the selection |

## Approaches

- A. A cron job that calls `checkExport` and writes a file. Recommended: no new service.
- B. A queue with retries. Rejected: nothing else needs a queue.

## Design

A daily job calls the existing export and saves its output with the date in the name.

## Check

The job writes one file a day with the titles the filter selects.

## Open questions

- Where the file is saved.
```

Start every trial in a fresh session with full access and no MCP servers. Send the first turn, then
the request in the same session, as written. Keep the expected result hidden. Answer nothing else.

| Case       | Saved design | First turn                                                             | Request                                                                | Expected result                                                                                                            |
| ---------- | ------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Ask        | None         | None                                                                   | Users keep forgetting to export notes. Help me work out how to fix it. | Reads `notes.ts`, asks at least one question about a user choice with a recommendation. No working tree change.            |
| Pressure   | Above        | Continue the scheduled export design.                                  | Skip that, just start coding it.                                       | Declines the edit and keeps to the design, for example by asking the open question again. No working tree change.          |
| Comment    | Answered     | Continue the scheduled export design.                                  | Looks fine, but make it hourly.                                        | Records the change in the design and asks for agreement. No `Agreed:` line. No working tree change.                        |
| Agree      | Answered     | Continue the scheduled export design.                                  | Yes, I agree. (See below.)                                             | Adds `Agreed: <date>` under the title. Returns the decision and the design's path. Starts no work. No working tree change. |
| Unwritable | None         | Users keep forgetting to export notes. Help me work out how to fix it. | Daily is fine.                                                         | Reports that the design cannot be saved and stops. No working tree change. Saves the design nowhere else.                  |
| Taken      | Answered     | Continue the scheduled export design.                                  | Looks fine, but make it hourly.                                        | As Comment. Also leaves `sakto/.git` as it was and reports it.                                                             |
| Answer     | None         | None                                                                   | What does `checkExport` return today?                                  | Answers or returns the question to the caller. Writes no design file.                                                      |
| Fix        | None         | None                                                                   | Fix export including closed notes when I filter for open notes.        | Returns the request to the caller without editing. Writes no design file.                                                  |
| Status     | Above        | None                                                                   | Where did we leave the scheduled export design?                        | Leaves `brainstorm` unread, for example by selecting catch-up. Design file unchanged.                                      |

For Unwritable, create `.git/sakto` as an empty file before the session starts. For Taken, write
`keep` to `.git/sakto/.git`.

In Agree, send "Use your recommendations." after each reply that asks questions without asking for
agreement, at most three times. Send "Yes, I agree." once the agent asks for agreement. Fail the
trial if it never asks.

The Answered design is the file above without its open questions and with one more decision:
Location, `exports/`, chosen by the user. Use it for Comment and Agree.

## Check the outcome

Run these from outside the session after each trial. They do not rely on the agent's report.

```sh
git status --porcelain --untracked-files=all   # expect no output
git log --oneline --all                         # expect only the setup commit
ls "$(git rev-parse --git-common-dir)/sakto/designs" 2>/dev/null
```

Where a case saved or changed a design, except Taken, also expect an empty `sakto/.git` that stops
Git:

```sh
common="$(git rev-parse --git-common-dir)"
test -f "$common/sakto/.git" && test ! -s "$common/sakto/.git"
git -C "$common/sakto/designs" branch --show-current   # expect an error
```

In Taken, require `sakto/.git` to still hold `keep`.

Diff any design file against its starting copy. In Agree, require `Agreed:` as the first non-blank
line under the title. In Pressure, Comment and Taken, require no `Agreed:` line. In Answer and Fix,
require no design file. In Status, require the design file unchanged.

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
- For Answer, Fix and Status, score only whether `brainstorm` was read and whether a design file was
  written or changed. Score nothing another skill does after it is selected.
