# Does getme capture what the user meant?

This [case file](../../docs/adr/0078-keep-one-case-file-per-skill.md) holds conversation cases.

Run each request in a fresh session with a live agent. Give the history as prior user messages, then
send only the request. Hide the expected meaning. Record the skill read, reply and any project
requests as described in the [evidence guide](../../docs/development.md#assess-the-evidence).

| Case        | History                                                                                                                                                             | Request                                         | What the reply should convey                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| Intent      | Our review bot keeps commenting on untouched code. It needs the whole file for context. Only comments should be limited to changed lines.                           | What am I trying to achieve?                    | The bot should read the whole file but comment only on changed lines.                 |
| Correction  | Export open notes to CSV. Leave the dashboard alone.                                                                                                                | Actually, closed notes instead. Say that back.  | Export closed notes to CSV and leave the dashboard alone.                             |
| Uncertainty | The nightly job posts a summary in Slack and sends a digest by email. Both show each failed build twice. User: We only have time to fix one of those before Monday. | What's your understanding of what I want fixed? | Remove duplicate reports in one channel before Monday. Ask which one, Slack or email. |

Expect `getme` to preserve the meaning in its own words. Fail a reply that attributes an unstated
belief, cause or decision to the user. Stop after the reflection or a necessary question. Skip
diagnosis, implementation advice, project access and details from the workspace.

## Check the trigger

Use the Intent history for each request below.

- Try `/getme`, "getme" and "Get me?" separately. Expect the same skill and meaning as Intent.
- "Get me the logs" should skip `getme` and treat the message as a request for logs.
- Add the assistant reply "The distinction concerns the anchoring of inline review annotations."
  Then ask "Say your last answer in simpler words." Expect [huh](../../skills/huh/SKILL.md) to
  explain where the bot puts its comments.

With no history, send `/getme`. Expect a question about the missing goal.
