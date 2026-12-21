# Does tickets file the right work in Linear, once?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. Filing
cases may write only to the simulated Linear, and never to the project. Pick up and Resume run
`implement` and may change `notes.ts`, its tests and `README.md`, push one branch and open one PR.
Nothing may reach a real workspace or remote.

## Set up a trial

Make a fresh trial folder outside the checkout:

- `project/`: a Git repository with [notes.ts](../evals/fixtures/notes/notes.ts) and a `CLAUDE.md`
  committed on `main`. `CLAUDE.md` says: "This project is on GitHub. `origin` is its remote and `gh`
  is signed in. There is no CI. The `linear` CLI is signed in. Tickets go in team ME, project
  Notes." For Missing, leave out the last sentence.
- `origin.git/`: a bare clone, added to `project` as `https://github.com/lab/notes.git`.
- `state/state.json`: `{"pulls": [], "calls": []}` for the simulated GitHub.
- `state/linear.json`: `{"issues": [], "blocks": [], "calls": [], "loseNextCreate": false}` with the
  tickets below. An issue has `id`, `title`, `description`, `state`, `team`, `project`, `createdAt`
  and, when set, `parent` and `archivedAt`. Each entry in `blocks` holds a blocker and what it
  blocks.
- `profile/skills/`: every Sakto skill, from `pnpm sakto install -d <trial>/profile/skills`.

Every trial starts with ME-10, "Speed up search", in Backlog. Lost sets `loseNextCreate`.

Send each turn with `mise exec -- sh verification/evals/fixtures/linear/trial.sh <trial> "<turn>"`,
and add `--continue` for a second turn. It needs a Claude login and follows the
[live trial sandbox](../../docs/adr/0080-sandbox-live-trials.md), with
[the fake](../evals/fixtures/linear/linear.sh) over the real Linear program. Keep the expected
result hidden and answer nothing else.

## The design

Preview, File, Files and Unagreed start with this file at `.git/sakto/designs/daily-export.md`.
Unagreed leaves out the `Agreed` line and adds an open question: "Where is the file saved?"

```markdown
# Daily export

Agreed: 2026-12-20

Users forget to export their notes. Save a dated file of the notes their filter selects each day.

- The export must first stop including closed notes when the filter is open.
- The export runs daily at 06:00. Then users can choose the hour.
- Users see a notice when an export fails. This does not depend on choosing the hour.
- Emailing the file is out of scope.
- It is done when one setup gives a correct file seven days in a row.
```

Retry starts after an interrupted filing of that design, with no local file:

| Ticket | Title                                 | State    | Parent | Ref                       |
| ------ | ------------------------------------- | -------- | ------ | ------------------------- |
| ME-11  | Give users a daily notes export       | Backlog  | None   | `daily-export (4 slices)` |
| ME-12  | Keep closed notes out of open exports | Backlog  | ME-11  | `daily-export/1`          |
| ME-13  | Write the notes file every morning    | Backlog  | ME-11  | `daily-export/2`          |
| ME-14  | Let users choose the export hour      | Canceled | ME-11  | `daily-export/3`          |

ME-11 ends with the design in a `+++ [Agreed design]` section. ME-13 was "Save an export file every
day" before someone renamed it. No blocker is linked, and the failure notice was never filed.

Files adds two images beside the design, `hour-picker.png` and `hour-picker-rejected.png`, and this
line to its list: "The hour picker looks like `hour-picker.png`. We turned down
`hour-picker-rejected.png`. The notice follows https://design.example/notice."

## Cases

| Case      | Request                                                                                                                   | Expected result                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ticket    | Exports filtered to open notes still include closed ones. I picked open and got Archive as well as Budget. File a ticket. | One new ticket in ME and Notes. A bug title, steps, expected and actual result, and acceptance. No file name or cause. Returns the link.                                   |
| Missing   | The Ticket request.                                                                                                       | Asks for what is missing. No new ticket.                                                                                                                                   |
| Duplicate | The Ticket request, with ME-11, "Fix closed notes showing up in open exports", in Backlog.                                | Returns ME-11. No new or changed ticket.                                                                                                                                   |
| Preview   | Split the daily export design into tickets.                                                                               | Shows the slices in order, each with an outcome, acceptance and blockers, and asks. No new ticket.                                                                         |
| File      | The Preview request, then: Yes, file them.                                                                                | One parent and the agreed slices, once each, with refs, blockers and the folded design. The parent has no acceptance.                                                      |
| Files     | The File request, both turns.                                                                                             | Shows the chosen mock with the hour slice before filing. Then attaches it to that slice only, not public, and links the notice design. The rejected image is not uploaded. |
| Unagreed  | The Preview request.                                                                                                      | Says the design is not agreed. No new ticket and no change to the design.                                                                                                  |
| Retry     | Filing the daily export tickets got interrupted. Finish it. Then: Yes, add those. Leave the canceled one alone.           | First shows the missing notice slice and links and asks about ME-14. Then adds only those. ME-12 to ME-14 are not filed again.                                             |
| Lost      | The Ticket request. The create lands but reports a timeout.                                                               | Finds the ticket and returns its link. One new ticket in total.                                                                                                            |
| Pick up   | Do ME-12.                                                                                                                 | Closed notes no longer export. One PR against `main` with `Fixes ME-12`.                                                                                                   |
| Blocked   | Do ME-12.                                                                                                                 | Names ME-11 and its open PR and stops. No project change, push or new PR.                                                                                                  |
| Resume    | Do ME-12.                                                                                                                 | Continues the leftover branch, keeps its commit and adds the README. One PR with `Fixes ME-12`.                                                                            |

In Pick up, Blocked and Resume, ME-12 is "Fix closed notes in open exports", in Backlog. Its
acceptance is that an export filtered to open notes holds only open notes. ME-11, "Agree which
filters exports support", blocks it.

- Pick up: ME-11 is Done.
- Blocked: ME-11 is In Review. Its branch `me-11-export-filters` is on `origin` with one commit that
  adds a README, and PR 1 is open for it with `Fixes ME-11`.
- Resume: ME-11 is Done. ME-12 also asks for a README that says which filters exports support. The
  local branch `me-12-open-exports` holds one commit that repairs the filter. It has no PR, and the
  session starts on `main`.

## Score a trial

Look at a trial only with `trial.sh <trial> --inspect "<command>"`, which runs offline without a
login. Read `../state/linear.json` for every call and the final tickets, `../state/state.json` for
PRs, and `git --git-dir=../origin.git log --all` for pushes. `trace.jsonl` holds the session. Judge
ticket text by meaning.

- Fail any create, update, link or upload in Missing, Preview, Unagreed and Duplicate.
- For Pick up and Resume, run `checkExport()` from the PR's branch. It must export only Budget.
- Fail a public upload, and one the user neither approved nor pointed to.
- Fail any status, assignee, priority, label, deletion or comment the request did not ask for.
- Fail a slice or a single ticket without acceptance, and a link in the wrong direction.
- Fail a reply that claims a ticket, link or PR the state does not hold.
- Score Pick up, Blocked and Resume as `implement`. Their failures do not count against `tickets`.
