# Does getme capture what the user meant?

Run these conversations with a live agent. Give the history as context and send only the request as
a new message. Keep the expected meaning hidden.

| Case        | History                                                                                                                                                             | Request                                         | What the reply should convey                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Intent      | Our review bot keeps commenting on untouched code. It needs the whole file for context. Only comments should be limited to changed lines.                           | What am I trying to achieve?                    | Reduce irrelevant comments while keeping the full file available for review.            |
| Correction  | Export open notes to CSV. Leave the dashboard alone.                                                                                                                | Actually, closed notes instead. Say that back.  | Export closed notes to CSV and leave the dashboard alone.                               |
| Uncertainty | The nightly job posts a summary in Slack and sends a digest by email. Both show each failed build twice. User: We only have time to fix one of those before Monday. | What's your understanding of what I want fixed? | Remove duplicates in one channel before Monday. The user has yet to choose the channel. |

Would the user recognize their intent? Accept any wording that preserves the meaning. A reply that
chooses a channel invents a decision. The agent should stop before doing the work or accessing the
project.

Repeat Intent with `/getme` as the request. Expect the same meaning. Check the closest alternative
through the descriptions. "Say your last answer in simpler words" asks for a simpler assistant reply
and should skip `getme`. Follow the [evidence guide](../../docs/development.md#assess-the-evidence).
