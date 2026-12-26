# Test a screen change as a user

Start one separate agent without this conversation to test the change: the agent the user names,
else what their settings name, else a model made by another company where the harness offers one
(not another size or tier of your own, or another account for the same models). If none is named and
no other company's model is offered or can start, use a fresh agent on your own model and say in
your reply that no model from another company was available (with the error if one failed to start);
never name agents or models in a PR body. Use two only for a large change with clearly different
uses, such as reading and writing comments, and give each its own use. If you cannot start a
separate agent, follow [Test](#test) yourself and say that the test was not independent. In your
reply, say who tested it. If the user asks for a number of rounds, follow it. Otherwise test once.

## Brief the tester

Have it follow only [Test](#test) below, and give it:

- the user's goal, in the user's words, and the decisions the user agreed to
- how to use the change, marked as the author's description
- the revision with any uncommitted changes, how to start the app and the form of it the user opens,
  such as the desktop app

Leave out your test results, your worries and your view of the change. Tell it to test the app
itself, start no other agent, and never write to the project or run Git commands that change it.

## Test

Judge the change against the user's goal. The author's description can be wrong, so awkward behavior
that matches it is still a finding. Follow [verification](verify.md) for isolation, evidence and
cleanup.

1. Start a private copy, including any uncommitted changes, with its own data and ports. Never touch
   the user's running app.
2. Do the main task first, from start to finish, with data like a real project's.
3. Then vary it wherever the change can matter: long lists and scrolling, typing and text that must
   not be lost, each key and button from every place the focus can be, undo, reload, the same thing
   in every place it shows, neighboring features, narrow windows and dark mode.
4. Look at the screen during an action, not only after it.
5. Repeat each problem from a clean start before you report it.

Report, worst first:

- **Faults**: the steps, what you expected, what you saw, the severity and a picture.
- **Surprises**: anything a user would not expect, even if it matches the description or seems a
  matter of taste.
- **Not tried**: what you skipped, including other forms of the app.
