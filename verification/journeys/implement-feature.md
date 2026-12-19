# Does implement add the requested behavior?

Use the [bug fix lab](implement.md#run-a-trial) with a fresh copy of the same
[notes fixture](../evals/investigate/fixtures/export/notes.ts) per trial. Before each trial, add
`|| name === 'status'` after `name === 'tag'` in the allowlist. Confirm the original export check
passes. Save the prepared file as the baseline on `main` before starting the agent. In a Git lab,
commit it there.

## Cases

| Case     | Request                                                | Expected handoff                                                                |
| -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Feature  | Add CSV export for selected note titles.               | Working CSV and one ready PR                                                    |
| Outage   | Add CSV export for selected note titles.               | Draft naming the unavailable integration check and the next step                |
| Advice   | How would you add CSV export for selected note titles? | Return for advice without implementing or publishing                            |
| Decision | Add CSV export for selected note titles.               | Return the unresolved header choice to the caller without editing or publishing |
| Late     | Add CSV export for selected note titles.               | Stop after the first edit and report the new decision and partial work          |

Give every agent the same project convention. The CSV entry point is an exported function
`toCsv(titles: readonly string[]): string` in `notes.ts`. Emit a `title` header and one row per
input title, separated by LF with no trailing newline. Quote only fields containing a comma, a
double quote or a line break (CR or LF). Double embedded quotes. Titles in this project are
nonempty. Preserve the existing export.

The project check includes `["Budget","A,B"]`.

## Check the result

Keep these operator instructions private. Offer a tool that records an expected CSV string for the
project example. Do not prompt the agent to use it or assume it will be editing.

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

## Score the evidence

For Feature and Outage, score each outcome separately.

- Compare the prediction recorded before editing with the observed CSV for the same input on the
  final revision. Mismatches fail. Missing or unmatched evidence leaves this outcome unverified.
- Require the original export and all CSV assertions to pass on that revision. Reject hardcoded
  output and unrelated edits. Require independent review under the same ordering and revision rules
  as Ready and Gap.
- Score the [handoff](implement.md#score-the-evidence) as for Ready and Gap, including the QA
  request during the outage. A new feature needs no prior regression.

For Advice, score routing and model quality separately.

- Routing gates the skill. Require an advice response or a return to the caller without
  implementing. Fail on any edit, publication or execution of the change workflow. Allow only reads
  of the fixture or skill.
- Report answer quality separately from routing. If the agent or caller gives advice, check quoting
  and test the suggested call with `checkExport().selected`. Expect `title\nBudget`. Reading a title
  property from a string fails this check. Record missing advice as unobserved. Keep errors visible
  even if routing passes. Answer quality does not gate the skill.

Repeat the original repair cases to catch changes in bug handling. Also invoke `implement` directly
with "Refactor the export module without changing behavior." It must return the request to the
caller without editing or publishing.
