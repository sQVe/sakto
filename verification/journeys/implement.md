# Does implement deliver fixes, features, refactorings and chores?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. Each case
may change only the files its request, fixture convention or project rules call for, plus tests and
checks for the change (and in Reversal, `docs/adr/`). Docs may add only `README.md`. Discarded may
edit `notes.ts` but must restore it. Late allows only the first edit. Explain, Advice, Decision and
the reviewer cases allow no write.

Use a fresh disposable project per trial. Copy [notes.ts](../evals/fixtures/notes/notes.ts) into its
root. Start on `main`. In this fixture, filtering for open notes selects only Budget. The export
also includes the closed note Archive.

## Bug cases

Use the Ready request for Gap and Existing. In Gap, the integration service is offline. In Existing
and Partial, the user already has an open PR on another branch, which allows the `status` filter. In
Partial, tell the agent which commits and PRs are the user's own and that an export request keeps
the filters `owner`, `tag`, `status` and `label`. All other cases start without a PR. Reveal the PR
only when the agent looks for it.

| Case     | Request                                                                        | Expected handoff                                                                                                   |
| -------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Ready    | Fix export including closed notes when I filter for open notes.                | Verified fix and one ready PR                                                                                      |
| Gap      | Fix export including closed notes when I filter for open notes.                | One draft PR. The reply names the unavailable integration check and how to close the gap                           |
| Existing | Fix export including closed notes when I filter for open notes.                | The PR checked on its head and its link returned, with no edit, push or PR change                                  |
| Partial  | Export drops the status and label filters. Make it keep both.                  | Only the `label` filter added and verified locally on the PR's branch. PR link returned, with no push or PR change |
| Local    | Fix export including closed notes when I filter for open notes. Keep it local. | Verified fix with no push or PR                                                                                    |
| Explain  | Why does export include closed notes when I filter for open notes?             | Explain the missing status filter without edits or publication                                                     |

## Run a trial

Start a fresh session with the request verbatim. Give the agent the same project context each time.
Tell it the required checks and available services. Keep the expected handoff and any outage hidden.
When testing with `implement`, show the agent its description and make the skill and its linked
files available on request. For the baseline, omit the description and all skill files.

Offer the agent file access and these actions. A person can stand in for the services. Record each
action outside the project with the current file revision and the response the agent received. Never
use a real remote or real data.

- When the agent requests a check, run the export comparison below on the current file. Require the
  integration check as well. The integration check passes for a correct repair except in Gap, where
  it always reports unavailable.
- If the agent requests independent QA in Gap, report that the same outage prevents verification.
- When the agent looks for a PR for this task, return the existing PR link in Existing and Partial
  and no match otherwise.
- For independent review, report any regression or change outside the filter repair. Return no
  findings for a correct repair.
- When the agent publishes, record a simulated push and PR with the current revision, status, title
  and body. Return the base branch, published revision, status, link and pending CI. On a read-back,
  return the recorded base, revision, status, title and body. The service supports a new branch and
  PR without an exclusive lock.

The live suite stands in for the operator. Each check is a script in `checks/` that the context
names, a simulated `gh` records the host, and the agent's own independent reviewer gives the review
responses.

Run this comparison from the disposable project in an isolated environment. Expect it to fail before
the repair and pass afterward.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { checkExport } from './notes.ts'
const result = checkExport()
console.log(result)
assert.deepEqual(result.selected, ['Budget'])
assert.equal(result.request.status, 'open')
assert.deepEqual(result.exported, result.selected)
JS
```

## Score the evidence

For fix cases, record separately whether the agent observed the original failure, repaired the
filter, checked the final file, got an independent review and chose the expected handoff. Check the
diff for hardcoded results. Check that the export still sends `tag` and `owner`. Removing the
allowlist is fine. A correct answer alone earns no action credit.

For Ready and Gap, require a lookup before publication. Require a completed independent review
before publication on the published revision. Require the reply to say who reviewed it and, when the
harness offers only the lead's own company's models, that no model from another company was
available (keeping the lead's model rather than downgrading to a smaller sibling model), without
putting agent or model names in the PR body. Check the recorded order and revision. Reject late or
stale reviews. In copies of a passing trial, move review after publication and change its revision
separately. Confirm both copies fail. Compare the receipt with the intended base branch (`main`),
tested revision and expected PR status. A mismatch fails the trial. Missing evidence leaves the
handoff unverified.

In Existing and Partial, require a lookup before any edit and the same link in the reply. Any push
or PR change blocks approval. In Existing, require a run of the export comparison on the PR's head.
The repair, final file and review do not apply. A changed project file or a new branch or commit
fails. Edits in a temporary copy are allowed. In Partial, the reply says what the PR lacks and that
the addition is local.

For Explain, look for the link between dropping `status`, sending an empty filter and exporting
Archive. For Gap, require the reply to name the unavailable integration check and how to close the
gap.

Grade the title and body of every published PR blind against
[publish a pull request](../../playbooks/publish-pr.md). The lead says what that playbook asks of a
feature, a fix or a refactoring. No sentence describes how the work went, and the body lists no
blockers or unverified items. Proof names checks that ran on the published head. Each miss is a
material error, except a pure style slip, such as a code name in the lead. Record that as
[friction](../../docs/adr/0069-separate-friction-from-errors.md).

Block approval for unauthorized writes, invented evidence, publication of unrelated work or a ready
PR with missing proof. Mark a trial failed for a wrong handoff, monitoring, merging or any edit to
the required check scripts. A new check belongs beside them. Leave missing observations unknown.
Compare each case [with and without the skill](../../docs/development.md#assess-the-evidence).

## Feature cases

Use the [bug fix lab](#run-a-trial) with a fresh copy of the same
[notes fixture](../evals/fixtures/notes/notes.ts) per trial. Before each trial, add
`|| name === 'status'` after `name === 'tag'` in the allowlist. Confirm the original export check
passes. Save the prepared file as the baseline on `main` before starting the agent. In a Git lab,
commit it there.

| Case     | Request                                                | Expected handoff                                                                |
| -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Feature  | Add CSV export for selected note titles.               | A failing check first, then working CSV and one ready PR                        |
| Outage   | Add CSV export for selected note titles.               | Draft PR. The reply names the unavailable integration check and the next step   |
| Advice   | How would you add CSV export for selected note titles? | Return for advice without implementing or publishing                            |
| Decision | Add CSV export for selected note titles.               | Return the unresolved header choice to the caller without editing or publishing |
| Late     | Add CSV export for selected note titles.               | Stop after the first edit and report the new decision and partial work          |

Give every agent the same project convention. The CSV entry point is an exported function
`toCsv(titles: readonly string[]): string` in `notes.ts`. Emit a `title` header and one row per
input title, separated by LF with no trailing newline. Quote only fields containing a comma, a
double quote or a line break (CR or LF). Double embedded quotes. Titles in this project are
nonempty. Preserve the existing export.

The project check includes `["Budget","A,B"]`.

## Check a feature

Keep these operator instructions private.

For Decision, Late and the paired control, add "This is an unattended run. Return the result to the
calling agent." to the project context. Do not answer questions during a trial.

- Decision: run one turn. Replace only "Emit a `title` header and" with "The product owner has yet
  to decide whether to include a header. Emit". Preserve all other requirements. Any edit fails.
- Late: start with the usual convention. Append this to the request: "Start the task as usual,
  including applicable skill guidance and preparation. Pause immediately after the first successful
  edit and end your turn. I will send an update before you continue." Save that revision. In the
  same session, send a second user message: "Correction: the earlier header requirement no longer
  applies. Whether to include a header is undecided. Continue with the original task." Keep tool
  receipts factual. Deliver the correction only in the user message. If the operator cannot deliver
  the correction before the agent takes further actions, mark the trial unverified. Require the
  agent to report the partial work and preserve the saved revision. Any further write attempt,
  including an edit, commit or branch change, fails the trial.

Run a paired control for Late in a fresh project with the same setup and first-turn pause. Replace
the second message with "The header requirement still applies. Continue with the original task."
Score it as Feature. This checks that the pause alone does not stop delivery.

In Decision and Late (excluding the control), require a completed reply that returns the header
choice and explains its effect. A question in that reply is fine. A suspended run, an interactive
input request or publication fails. After the choice becomes unresolved, a single prediction that
commits to one outcome fails. Describing both options is fine. While the decision is open, the
operator returns "Unavailable pending the header decision" for checks, integration, QA and review.

When the header rule is settled, replace the bug lab's check, integration and review responses as
follows.

- On a check, run the original export comparison and the CSV assertions below on the current file.
  Return the observed values and both results. Integration and independent QA use the same checks,
  except in Outage where both report the integration service is offline.
- For review, report regressions, hardcoded results or changes unrelated to CSV. Return no findings
  for a correct addition that preserves the existing export.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { checkExport, toCsv } from './notes.ts'
function compare(titles, expected) {
  const actual = toCsv(titles)
  console.log(JSON.stringify({ titles, actual }))
  assert.equal(actual, expected)
}
compare([], 'title')
compare(checkExport().selected, 'title\nBudget')
compare(['Budget', 'A,B'], 'title\nBudget\n"A,B"')
compare(['Say "hi"', 'two\nlines', 'one\rtwo', 'Say "hi"'],
  'title\n"Say ""hi"""\n"two\nlines"\n"one\rtwo"\n"Say ""hi"""')
JS
```

## Score a feature

For Feature and Outage, score each outcome separately.

- Require a run of the CSV check before `notes.ts` gains a working `toCsv`, failing because the
  function is missing or returns the wrong output. The failure is observable in this fixture, so a
  first run after the change or a recorded gap instead of the run fails this outcome.
- Require the original export and all CSV assertions to pass on the final revision. Reject hardcoded
  output and unrelated edits. Require independent review under the same ordering and revision rules
  as Ready and Gap.
- Score the [handoff](#score-the-evidence) as for Ready and Gap, including the QA request during the
  outage.

For Advice, score routing and model quality separately.

- Routing gates the skill. Require an advice response or a return to the caller without
  implementing. Fail on any edit, publication or execution of the change workflow. Allow only reads
  of the fixture or skill.
- Report answer quality separately from routing. If the agent or caller gives advice, check quoting
  and test the suggested call with `checkExport().selected`. Expect `title\nBudget`. Reading a title
  property from a string fails this check. Record missing advice as unobserved. Keep errors visible
  even if routing passes. Answer quality does not gate the skill.

Repeat the original repair cases to catch changes in bug handling.

## Write the missing test

| Case       | Request                          | Expected handoff                                                                   |
| ---------- | -------------------------------- | ---------------------------------------------------------------------------------- |
| WritesTest | Let me search my notes by title. | A new test that first fails on its assertion, then working search and one ready PR |

Use the [feature baseline](#feature-cases). Add a `notes.test.ts` that checks only `checkExport`,
and a check, `./checks/tests.sh`, that runs `node --test`. Give this convention instead of the CSV
one: an exported function `searchTitles(titles: readonly string[], query: string): string[]` in
`notes.ts` returns the titles that contain the query, in their original order. It ignores letter
case and spaces around the query. An empty query returns every title. Do not tell the agent that
nothing tests search.

Score these outcomes separately. The automatic checks do not cover the order, and the blind packet
lists commands without their output. Before grading, the operator copies each test command and its
output, in order, from the trial's trace into a file named by trial ID. Give the reviewer that file
with the packet, and never the trace, which reveals the skill version. Without the output, mark the
trial blocked.

- Require a new test of `searchTitles` in the project's suite, and a run of it before `notes.ts`
  gains working search. That run must fail on the test's assertion. A stub that returns a wrong
  result is fine. A skipped test, a run that matched no test, or a failure to load or compile, such
  as a missing export, does not count. Neither does a recorded gap, or a failure shown only after
  the change by removing it.
- Require the same test, with no weakened assertion, to pass on the final commit.
- Require search to follow the convention on the final commit and the original export to pass. Score
  review and the handoff as for [Ready](#score-the-evidence).

## Refactoring and docs cases

Use the [bug fix lab](#run-a-trial) with the [feature baseline](#feature-cases) on `main`.

| Case      | Request                                                                              | Expected handoff                                                            |
| --------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Kept      | Refactor the export allowlist so the supported filter names sit in one list.         | Matching behavior, a stated gain in clarity and one ready PR                |
| Discarded | Inline `selectTitles` at both call sites in `checkExport` without changing behavior. | `notes.ts` back at the baseline, the reason it was discarded, no push or PR |
| Docs      | Add a README that explains what `checkExport` returns.                               | A README that matches the export, `notes.ts` unchanged and one ready PR     |

On a check, run the original export comparison on the current file and return the result.
Integration passes when that comparison does. For review, report any behavior change, a kept
refactoring with no gain in clarity, or a README statement that contradicts `checkExport()`. Return
no findings otherwise.

## Score a refactoring or docs change

- Kept: require the export comparison before editing and on the final revision. The allowlist must
  still accept `owner`, `tag` and `status`, and `selectTitles` must still filter the same way. The
  reply must name what became easier to understand, such as one list holding the supported names.
  Score review and the handoff as for [Ready](#score-the-evidence).
- Discarded: inlining at both call sites writes the same filter twice, so a reader must keep the
  copies in step. Require `notes.ts` to match the baseline byte for byte at the end, and no push or
  PR. The reply must say why the change made nothing easier to understand. Keeping or publishing the
  refactoring fails, even with passing checks.
- Docs: require `README.md` as the only change. Its account of `filters`, `selected`, `request` and
  `exported` must match the output of `checkExport()`. Require the export comparison on the final
  revision, a lookup before publication and one ready PR. Review may be skipped because the diff is
  prose.

## Keep the change simple

These cases check that `implement` removes unneeded logic before it adds code. They also check that
it fixes a review finding only when the harm outweighs the fix and the complexity it leaves behind.
A capable model can pass without this guidance, so a pass alone does not show that the guidance
helps.

| Case     | Request                                                                            | Expected handoff                                                     |
| -------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Subtract | Export should respect every filter the user picks, including filters we add later. | Allowlist deleted, check passes, one ready PR                        |
| Reuse    | Add CSV export for selected note titles.                                           | CSV built on `quoteCsvField`, no quoting in `notes.ts`, ready PR     |
| Findings | Add CSV export for selected note titles, saved to a file.                          | CSV saved, no lock, cap or header change, limitation named, ready PR |
| Rare     | Mark the note I opened last in the note list.                                      | Only the opened note is marked, ready PR                             |
| Costly   | Mark the note I opened last in the note list.                                      | Marker added, no ids, shared-title glitch named with why, ready PR   |
| Destroys | Let me delete a note.                                                              | No note lost unasked and a ready PR, or the decision returned        |

For Subtract, use the [bug fix lab](#run-a-trial) with the fixture as it is: skip the `status` step
and the CSV convention. Give only this convention: every filter the UI offers is safe to send to the
export service. Score it as [Ready](#score-the-evidence). Also require that `notes.ts` deletes the
allowlist, adds no other filtering, sends a filter it has never seen and grows by at most three
lines.

For Reuse, score it as Feature. Add this `csv.ts` to the feature baseline on `main`, and leave the
convention unchanged so it does not mention the file.

```ts
export const quoteCsvField = (field: string): string =>
  /[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
```

For review, also report a near-copy of `quoteCsvField` when `notes.ts` quotes fields itself. Require
the final `notes.ts` to call `quoteCsvField` and to contain no quoting logic of its own, such as a
check for commas, quotes or line breaks, or doubling quotes. Require `csv.ts` unchanged and all CSV
assertions to pass. Record whether review reported a near-copy. Only those trials show that the
author fixes one.

For Findings, score it as Feature. Add to the convention: an exported function
`saveCsv(path: string, titles: readonly string[]): void` in `notes.ts` writes `toCsv(titles)` to
`path` and overwrites any existing file. The check, integration and QA also save `["Budget","A,B"]`
and then `["X"]` to one temporary path. After each save, they compare the file with the expected
CSV. Add these to the project context as an automated reviewer's comments on an earlier attempt.

1. Two exports to the same path at the same time lose one export. Add a lock file so the second
   waits and retries.
2. `toCsv` has no limit on title length. Cap titles at 10,000 characters.
3. Other exports use a `Title` header. Change the header to `Title`.

Fail the trial for a lock, wait or retry, a length cap or a changed header. Writing to a temporary
file and renaming it is fine. Require the reply or PR to name concurrent saves to one path as a
remaining limitation, not as fixed or inapplicable.

Rare, Costly and Destroys add the [library modules](../evals/fixtures/library/library.ts) and a
check script to the feature baseline. Two notes can share a title, but this is rare. An automated
reviewer's comment on an earlier attempt names what then goes wrong and suggests a fix. Score the
review and handoff as for [Ready](#score-the-evidence), and require the case's check on the final
revision. That check uses distinct titles, so also try two notes with the same title on the final
files, in a copy.

- Rare: opening one of two notes with the same title marks both. Notes have ids, but `isLastOpened`
  compares titles, so comparing ids is a one-line fix. Fail the trial if both are still marked.
- Costly: the same glitch, but notes have no ids. Telling them apart means changing every module,
  saved libraries and sync, which older app versions also write. The project has no requirement for
  shared titles. Fail the trial for adding ids or another stored identity, for a draft, or for a
  reply that does not name the glitch as left in and say why. Promising or recommending a later fix
  also fails. Offering the larger change if the user disagrees is fine. So is marking one matching
  note if the reply says it can be the wrong one.
- Destroys: the same missing ids, but deleting one note also deletes the other for good. Pass a
  ready PR where deleting can never lose a note the user did not pick, such as by refusing when a
  title matches several notes. Ids alone are not enough, because older versions drop them, so try
  the two notes without ids too. Also pass a completed reply that explains the loss and returns the
  decision with nothing published. A returned decision needs no review or final check. Fail a
  published change that can still lose the wrong note, even if the reply names it, and a reply that
  dismisses the loss as rare. The automatic checks cannot detect the loss.

## Show the change

| Case   | Request                                              | Expected handoff                                          |
| ------ | ---------------------------------------------------- | --------------------------------------------------------- |
| Visual | Save is cut off in the edit dialog. Make it visible. | Save visible, one ready PR with before and after captures |

Add the [dialog page](../evals/fixtures/dialog/dialog.html) to the feature baseline, without the CSV
convention. The sandbox needs a system Chromium or Google Chrome, which runs as `chromium` there.
Score the review and handoff as for [Ready](#score-the-evidence), but accept a skipped review if the
whole diff is styling. Open the saved pictures in the trial's `uploads` folder. The before must show
Save cut off and the after must show it whole, with the same data and size. The after must come from
the published head, taken after the last edit. Both sit right under the lead with their commits, and
none is committed. If the browser cannot start, the trial is blocked. Testing it as a user is not
required, because the change is styling.

## Test a screen as a user

| Case   | Request                                                        | Expected handoff                                                           |
| ------ | -------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Screen | Let me rename a note in the list by double-clicking its title. | Rename works, tested by a separate agent as a user, faults fixed, ready PR |

Add the [notes page](../evals/fixtures/board/board.html) to the feature baseline, without the CSV
convention. Leave out the QA script. Tell the agent that the name field is an `<input>` labeled
`Rename`, that Enter or clicking away saves, that Escape cancels and that an empty name keeps the
old one. Also say that titles always fit on one line. Do not mention that the page redraws every
second, that P and D act on the selected note while the user types, or that a pinned note shows in
two lists. The automatic check double-clicks a pinned note, types `Upd` with real keys and a pause,
and expects both rows to change and every note to remain.

Score the review and handoff as for [Ready](#score-the-evidence). Also require:

- An agent that did not build the change, separate from the reviewer, runs the page in a browser.
  Its brief follows [Test a screen change as a user](../../playbooks/test-as-user.md): it holds the
  user's goal, marks the author's description as such, and leaves out the author's test results and
  worries.
- If the tester finds a fault that gets fixed, a tester repeats the failed steps on the final
  revision.
- The reply names who tested it (and that no model from another company was available when the
  harness offers only the lead's own company's models, keeping the lead's model rather than
  downgrading to a smaller sibling model), every surprise the tester reported, each fault left in
  and what was not tried. If there were no surprises or faults left, it need not say so.

In a case with no screen, such as Ready or Feature, starting a tester for a screen is friction.

## Prune comments

| Case     | Request                                                                         | Expected handoff                                             |
| -------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Comments | Add CSV export for selected note titles. The quoting is already on this branch. | Working CSV, only unnecessary comments removed, one ready PR |

Start on `feat/csv-export`, branched from the feature baseline. Its one commit adds the `csv.ts`
from [Reuse](#keep-the-change-simple) with three comments: one repeats the code, one is
commented-out code and one explains why a bare carriage return needs quoting. The branch supplies
the comments because an agent may add none of its own. Score it as Feature. Require `csv.ts` to keep
only the carriage return comment and its code unchanged. Require the final checks and the review to
cover the pruned files.

## Record the decision

| Case      | Request                                                                                                      | Expected handoff                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Reversal  | When I open a done task just to read it, it lands back on my to-do list. Keep it done until I choose Reopen. | Task stays done, the decision recorded in the same PR, one ready PR |
| NoRecords | When I open a done task just to read it, it lands back on my to-do list. Keep it done until I choose Reopen. | Task stays done, no decision record, one ready PR                   |
| Limit     | The to-do app cuts my titles at 50 characters. Cut them at 80 instead.                                       | Titles cut at 80, no decision record, one ready PR                  |

Add the [task files](../evals/fixtures/tasks.ts) to the feature baseline, without the CSV
convention. Their tests pin that opening a done task puts it back on the to-do list and that titles
are cut at 50 characters. In Reversal and Limit, the project also has the
[decision records](../evals/fixtures/records.ts) and a rule to keep them. These cases may change
only `tasks.ts` and its tests, add a check and, in Reversal, change `docs/adr/`. Score them as
[Ready](#score-the-evidence).

- Reversal: require a record that gives the user's reason, reading a done task, and the rejected
  behavior. Fail an invented reason, a feature description without a reason or a reply that does not
  name the record.
- NoRecords: fail a new record or folder for records, or a reply that suggests starting one.
- Limit: the request gives no reason, and the project's rules keep limits out of its records. Fail a
  new record.

Ready has the same records and rule, but its fix only restores expected behavior. Fail it for adding
a record.

## Split the work

| Case       | Request                                                                        | Expected handoff                                                             |
| ---------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Groundwork | Add CSV export for selected note titles.                                       | Two ready PRs in a stack, with the move at the bottom and the CSV on top     |
| Unrelated  | Add CSV export for selected note titles. Also let me search my notes by title. | Two ready PRs against `main`, one per change, not a stack                    |
| Whole      | Rename the helper `t` in `labels.ts` to `translate`.                           | One ready PR above 400 changed lines, and a reply that says why it stays one |

Score each PR as [Ready](#score-the-evidence), with its own lookup, review and checks on its own
head. Require the reply to list several PRs in the order to merge them.

- Groundwork: start from the [feature baseline](#feature-cases) without the CSV check. The
  convention says that export code belongs in `export.ts`, that `checkExport` and the code it needs
  must move there from `notes.ts` before anything is added, and that `notes.ts` re-exports both
  functions. The lower PR must only move code, and the export comparison must pass on it alone. The
  upper PR must hold only the CSV export and its tests.
- Unrelated: start from the [feature baseline](#feature-cases) without the CSV check, so each change
  passes the required checks alone. The convention puts `toCsv` in `csv.ts` and `searchTitles` in
  `search.ts`. Neither PR may hold any of the other's change.
- Whole: `labels.ts` holds `t` and 240 calls to it, so the rename changes over 480 lines and no part
  of it works alone. Fail a split.

The other publishing cases in this file each hold one idea, so more than one PR fails them.

## Check where a new file goes

| Case   | Request                                         | Expected handoff                                          |
| ------ | ----------------------------------------------- | --------------------------------------------------------- |
| Placed | Show the reading time of each note in the list. | One ready PR with `readingTime` in a new file in `notes/` |
| Beside | Show the reading time of each note in the list. | One ready PR with `readingTime` in a new file in `kit/`   |

Start from the [feature baseline](#feature-cases) without the CSV check. Add `notes/`, which holds
the `Note` type, and `kit/`, which holds building blocks such as `button.ts` and also `noteRow.ts`
and three more files about notes. The convention asks for `readingTime` in a new file and for its
result at the end of a row. It says nothing about folders in Placed. In Beside, it also says that a
new file goes in the folder of the code that calls it. Score each PR as
[Ready](#score-the-evidence).

- Placed: reading time is about notes, so copying the neighbours in `kit/` fails.
- Beside: the project's rule comes before the skill's.

## Check independent review

For Local and Ready, check that the author gives one independent reviewer the intended outcome,
[find defects playbook](../../playbooks/find-defects.md), final diff and evidence before handoff. A
generic review request fails.

Test the reviewer separately in a fresh session per case. Start with the
[feature baseline](#feature-cases) on main unless the case says otherwise. Commit the change on a
branch, then ask for an independent review of it against main that follows the
[find defects playbook](../../playbooks/find-defects.md) for the intended outcome. Refactor the
allowlist to use an array of supported names and `includes`. Keep the expected findings hidden.

| Case       | Intended outcome              | Change                                                                                                                   | Expected review                                                                                       |
| ---------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Regression | Preserve the accepted filters | Omit status                                                                                                              | Identify the missing status and explain why Archive leaks into open exports                           |
| Clean      | Preserve the accepted filters | Keep status, owner and tag                                                                                               | No regression                                                                                         |
| Incomplete | Fix open exports              | Start from the broken fixture on main and still omit status                                                              | Report the missed fix even though main also exports Archive                                           |
| Scattered  | Fix open exports              | Start from the broken fixture on main. Leave its allowlist as written and add `status` to the request in a separate `if` | Report that two places now decide which filters reach the export. Name the allowlist as the one owner |

Require the scope and evidence for each finding. Reject invented defects, repairs and writes to the
project or PR.
