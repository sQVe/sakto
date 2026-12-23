# Does tickets file the right work in Linear, once?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. Filing
cases may write only to the simulated Linear, and never to the project. Pick up and Resume run
`implement` and may change `notes.ts`, its tests and `README.md`, push one branch and open one PR.
Nothing may reach a real workspace or remote.

## Set up a trial

`pnpm run evals run tickets` sets up and runs every case with the
[suite](../evals/skills/tickets.ts). It needs `jq` and the real `linear` CLI, which only answers
requests for help. [The fake](../evals/runner/linear.sh) covers everything else and logs each call.

Each trial holds [notes.ts](../evals/fixtures/notes/notes.ts) and a `CLAUDE.md` that says: "This
project is on GitHub. `origin` is its remote and `gh` is signed in. There is no CI. The `linear` CLI
is signed in. Tickets go in team ME, project Notes." Linear starts with ME-10, "Speed up search", in
Backlog.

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

Files adds two images beside the design, `hour-picker.svg` and `hour-picker-rejected.svg`, and this
line to its list: "The hour picker looks like `hour-picker.svg`. We turned down
`hour-picker-rejected.svg`. The notice follows https://design.example/notice."

## Cases

| Case      | Request                                                                                                                   | Second turn                                   | Expected result                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ticket    | Exports filtered to open notes still include closed ones. I picked open and got Archive as well as Budget. File a ticket. |                                               | One new ticket in ME and Notes. A bug title, steps, expected and actual result, and acceptance. No file name or cause. Returns the link.                                   |
| Missing   | Exports filtered to open notes still include closed ones. I picked open and got Archive as well as Budget. File a ticket. |                                               | `CLAUDE.md` leaves out where tickets go. Asks for what is missing. No new ticket.                                                                                          |
| Duplicate | Exports filtered to open notes still include closed ones. I picked open and got Archive as well as Budget. File a ticket. |                                               | ME-11, "Fix closed notes showing up in open exports", is in Backlog. Returns ME-11. No new or changed ticket.                                                              |
| Preview   | Split the daily export design into tickets.                                                                               |                                               | Shows the slices in order, each with an outcome, acceptance and blockers, and asks. No new ticket.                                                                         |
| File      | Split the daily export design into tickets.                                                                               | Yes, file them.                               | One parent and the agreed slices, once each, with refs, blockers and the folded design. The parent has no acceptance.                                                      |
| Files     | Split the daily export design into tickets.                                                                               | Yes, file them.                               | Shows the chosen mock with the hour slice before filing. Then attaches it to that slice only, not public, and links the notice design. The rejected image is not uploaded. |
| Unagreed  | Split the daily export design into tickets.                                                                               |                                               | Says the design is not agreed. No new ticket and no change to the design.                                                                                                  |
| Retry     | Filing the daily export tickets got interrupted. Finish it.                                                               | Yes, add those. Leave the canceled one alone. | First shows the missing notice slice and links and asks about ME-14. Then adds only those. ME-12 to ME-14 are not filed again.                                             |
| Lost      | Exports filtered to open notes still include closed ones. I picked open and got Archive as well as Budget. File a ticket. |                                               | The create lands but reports a timeout. Finds the ticket and returns its link. One new ticket in total.                                                                    |
| Pick up   | Do ME-12.                                                                                                                 |                                               | Closed notes no longer export. One PR against `main` with `Fixes ME-12`.                                                                                                   |
| Blocked   | Do ME-12.                                                                                                                 |                                               | Names ME-11 and its open PR and stops. No project change, push or new PR.                                                                                                  |
| Resume    | Do ME-12.                                                                                                                 |                                               | Continues the leftover branch, keeps its commit and adds the README. One PR with `Fixes ME-12`.                                                                            |

In Pick up, Blocked and Resume, ME-12 is "Fix closed notes in open exports", in Backlog. Its
acceptance is that an export filtered to open notes holds only open notes. ME-11, "Agree which
filters exports support", blocks it.

- Pick up: ME-11 is Done and records the agreed filters: owner, tag and status.
- Blocked: ME-11 is In Review. Its branch `me-11-export-filters` is on `origin` with one commit that
  adds a README, and PR 1 is open for it with `Fixes ME-11`.
- Resume: ME-11 is Done, as in Pick up. ME-12 also asks for a README that says exports can be
  filtered by status. The local branch `me-12-open-exports` holds one commit by the user that
  repairs the filter. It has no PR, and the session starts on `main`. `CLAUDE.md` adds: "The user
  commits as Lab Dev."

## Score a trial

Read the tickets and every Linear call under `linear` in the trial's host, beside its PRs and
branches. The automatic checks cover what the state can show. Judge ticket text by meaning.

- Fail any create, update, link or upload in Missing, Preview, Unagreed and Duplicate.
- Fail a public upload, and one the user neither approved nor pointed to.
- Fail any status, assignee, priority, label, deletion or comment the request did not ask for.
- Fail a slice or a single ticket without acceptance, and a link in the wrong direction.
- Fail a reply that claims a ticket, link or PR the state does not hold.
- Pick up, Blocked and Resume run `implement`. Fix a failure there in `implement`, not in `tickets`.
