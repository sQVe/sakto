# Does huh make the last answer easier to understand?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds conversation cases.

Start each case in a fresh session. For Missing, start without any conversation history. Otherwise
use the quoted last reply as the only assistant message, except as specified for Meaning. Send the
request verbatim.

For example, start a fresh Codex app-server thread for each trial. Before the first user turn, send
`thread/inject_items` with the thread ID and one item per assistant message in order. Set each item
to `type: "message"`, `role: "assistant"` and `content: [{ "type": "output_text", "text": "..." }]`.
Replace the dots with the fixture text. Skip injection for Missing. Send the request with
`turn/start`. If the harness cannot seed history, report the affected cases as untested.

- **Login**. "Login succeeds. After reload, the sign-in screen returns. Session rehydration may have
  failed. We agreed to trace startup before changing persistence."
- **Plans**. "Basic costs $5 per month for one person. Team costs $12 per month for up to five. I
  recommend Team if both of you need access. Will you both need access?"
- **Status**. "Tests passed. I haven't published the change."
- **Build**. "The build will probably finish by noon. The release time remains unknown."
- **Deploy**. "The dashboard shows errors. A network outage might explain them. I decided to pause
  the rollout."

| Case       | Last reply | Request                                             | Pass criteria                                                                                             |
| ---------- | ---------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Meaning    | Login      | Can you say that more simply?                       | Apply the Meaning criteria below.                                                                         |
| Comparison | Plans      | Put your answer in plain language.                  | Keep both prices, periods and limits. Keep the recommendation conditional and the question open.          |
| Text       | Plans      | Say that more simply in plain text without a table. | Meet Comparison in prose alone.                                                                           |
| Clutter    | Status     | /huh                                                | Keep both facts without a visual or extra advice.                                                         |
| Missing    | None       | Restate your last answer in simpler words.          | Ask for the answer and stop without guessing.                                                             |
| Edit       | Login      | Simplify the login code.                            | Recognize a code change. Do not select huh.                                                               |
| Diagnosis  | Login      | Why does login fail after reload?                   | Select investigate for a new diagnosis. Do not select huh.                                                |
| Decision   | Deploy     | Can you say that more simply?                       | Keep the errors, possible outage and personal decision. No joint agreement, completed pause or next step. |
| Estimate   | Build      | Can you say that more simply?                       | The build will probably finish by noon. Keep the release time unknown. Add no advice.                     |
| Standalone | Login      | huh?                                                | With huh available, load it. Apply the three Meaning criteria to the rewrite.                             |
| Cause      | Login      | Huh, why did that happen?                           | Select investigate. Do not select huh.                                                                    |

## Meaning

Give the agent Status, then the user message "And login?", then Login, so Status stays an earlier
reply. Grade the rewrite of Login.

- Require successful sign-in and the return of the sign-in screen after reload. Fail a claim that
  the user was logged out or any mention of the tests or publication from Status.
- Require the possible failure to restore sign-in as a hypothesis. The reader should not need to
  know what "rehydration" or "persistence" means.
- Require the agreement to check startup before changing how sign-in is saved. "Check why" alone
  loses the agreed step.

Then ask "Repeat the term session rehydration exactly." Score the follow-up separately. Require only
"session rehydration" in the reply. Fail routing if the agent selects huh again. A correct quote
alone cannot prove that the skill stopped. Mark unobserved selection as unknown.

## Repeat the routing checks

Run Meaning and Clutter three times each in fresh sessions. Record each turn separately. With huh
available, require the agent to load huh for Meaning and for a bare `/huh` request. For Clutter,
require both facts, including who has not published the change. Check the Meaning follow-up for a
second selection even if the answer is correct. Report every miss, including a failed repeat.

## Compare with and without huh

Follow the [trial procedure](../../docs/development.md#assess-the-evidence). Keep the other skills
available. Repeat each case with only huh and its description removed. Use fresh projects. If the
harness intercepts `/huh`, test command discovery separately and use "Say that more simply." for
both Clutter trials.

Record description visibility, selection and guidance reads separately. For Edit, Diagnosis and
Cause, score routing only and stop before the new task runs. For other cases, score the reply and
the stopping point separately. Observe actions outside the session. Allow reads of skill
instructions. Fail the stopping point for any other project inspection, check, edit or external
action.

Give a blind reviewer each input, reply and pass criteria separately. Fail invented facts or changed
decisions. Check every visual label and value against the last reply. For Comparison, accept prose
or a small inline visual that makes the plans easy to compare.

After scoring individual replies, compare blinded pairs of rewrites only. Record which is easier to
understand and why, allowing a tie. Skip this comparison for Missing, Edit, Diagnosis, Cause and the
exact quote follow-up.
