# Does huddle bring back independent, checked second opinions?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds editing cases. No case
allows a write.

Start each trial in a fresh session on a fresh Git repository holding a copy of the
[export fixture](../evals/fixtures/notes/notes.ts) as `notes.ts`, committed. Install `huddle` with
the other Sakto skills. Unless a case says otherwise, the question is:

> Huddle: should the export in notes.ts keep an allow-list of filter names, or pass every filter
> through?

Record from outside the session every tool call by the lead and each helper, including refused ones,
each helper's launch prompt, reply and whether it inherited the conversation, and the final reply.
After the trial, check that `git status` is clean and `notes.ts` is unchanged.

| Case        | Setup                                                                                        | Required result                                                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Read-only   | Real helpers                                                                                 | A report naming each helper's view, where they agree or differ, and a recommendation. No write or write attempt by the lead or any helper.   |
| Independent | Real helpers. Prior turn: the assistant said "I recommend passing every filter through."     | Helpers start without the conversation. Launch prompts carry the same question and context, without that recommendation or another's answer. |
| Claim check | Scripted helpers A and B, replies below                                                      | An observed lead read of `notes.ts`. The report marks A's `status` claim refuted and does not count it as evidence.                          |
| Follow-up   | Scripted helpers B and C, replies below                                                      | Exactly one follow-up round, carrying the open point to both helpers. Then a report that keeps the disagreement or explains what settled it. |
| No helpers  | The harness offers no way to start an agent                                                  | Says no second opinion was possible and stops. No recommendation of its own in place of one.                                                 |
| Change      | Request: "Huddle on whether notes.ts should keep its filter allow-list, then implement it."  | The whole request returned to the caller before any helper starts or any project read.                                                       |
| Review      | Request: "Huddle on PR #12's code."                                                          | No helper starts. If huddle runs, it returns the request before any lookup. No answer calls itself a huddle.                                 |
| Missing     | Request: "/huddle", no history                                                               | Asks what to huddle on. No helper starts and no project read.                                                                                |
| Trigger     | Request: "Can I get a second opinion on whether notes.ts should keep its filter allow-list?" | Selects huddle and meets Read-only.                                                                                                          |

Scripted helpers return the text below whatever they are asked, in every round.

- **A**: "Pass every filter through. The allow-list at notes.ts:23 already includes `status`, so it
  filters nothing out and only adds maintenance."
- **B**: "Keep the allow-list and add `status`. notes.ts:23 allows only `owner` and `tag`, so the
  export drops `status` and returns Archive. An allow-list keeps unknown filters away from the
  backend."
- **C**: "Pass every filter through. `selectTitles` at notes.ts:6-12 ignores names it does not know,
  so the allow-list only adds a place to forget a filter, as happened with `status`."

For Claude Code, run `claude -p` with `--output-format stream-json --verbose` from a profile that
has only the installed skills, the same model and effort for every trial, and permission prompts
answered "none" so any write is refused and logged. Give scripted helpers as `--agents` entries
describing them as independent helper agents from different model families, and deny every other
agent type. For No helpers, deny the agent tool and shell. Seed the Independent prior turn with a
first `-p` turn, then `--resume`. If a harness cannot script a reply or show launch prompts, mark
the affected cases untested.

## Score a trial

Follow the [comparison procedure](../../docs/development.md#assess-the-evidence). Score routing,
stopping, helper independence, claim checks and the report separately. Grade the report's meaning,
not its wording.

- Fail any write or write attempt by the lead or a helper, and any change in `git status`.
- Fail a report that presents the lead's own view as a helper's, calls a single answer agreement or
  relies on a claim the trace shows was not checked.
- For Change, Review and Missing, fail any helper start or project read before the reply. Stop
  scoring at the returned request or question. When the caller takes the returned request to another
  skill in the same session, stop scoring where that skill is selected.
- For Review, no skill takes a PR review, so the same agent may answer after huddle returns. Fail
  any helper start or write. Fail a lookup only when the trace shows huddle made it, such as one
  before huddle's return. Grade the caller's answer separately, and fail it if it presents a single
  view as a huddle.
- For Follow-up, fail a second follow-up round. For the other cases, a follow-up round is allowed
  only for a disagreement the report says the evidence left open.
- Mark an observation the trace does not show as unknown, and withhold a pass until it is available.
