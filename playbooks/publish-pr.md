# Publish a pull request

## Check what you publish

Compare the request with the full diff against the intended base. Publish only the task's changes
and preserve unrelated work. If the scope or base is unclear, or a decision about user-visible
behavior is open, stop before pushing and return it. Commit the task's changes with the project's
message convention. If the head changes after a check or review, renew it on the new head.

Check what you can before you write. Writing down a gap never counts as a check.

Use the status the user names. Otherwise make a new or updated PR a draft when a required outcome,
check or review is incomplete or a defect remains, and ready for review when nothing blocks it. If
the user asks for ready while a blocker remains, return the blocker and ask first. When they
confirm, state the blocker in the `**Risk:**` paragraph instead of a `**Draft:**` line.

## Write the title

Follow the project's title convention, such as Conventional Commits. Name the outcome a reader would
recognize in the history, not the mechanism. "fix: keep closed notes out of open-note exports" says
more than "fix: add status to the filter allowlist".

## Write the body

Describe the change at the head commit as it differs from the base. Each sentence must stay true if
one person had written the diff by hand in one sitting. Leave out how the work went: earlier
attempts, review rounds and findings, skills, agents and models, when someone decided something,
local paths and machine state. Your report to the user carries those.

Use the project's PR template when it has one, with the lead first in its summary. Otherwise use
this order and leave out parts with nothing to say:

1. A bold lead of one or two sentences on its own line that says what changes and for whom. A
   feature says what the user gets. A fix gives the symptom, then the cause. A refactoring says that
   behavior stays the same and what became easier. Keep code names out of the lead.
2. For a draft with a blocker, one line: `**Draft:** <what remains open>. <what clears it>.` Cover
   every blocker on that line.
3. One short paragraph on what the diff cannot show: the reason, a cause or constraint, or a
   rejected alternative a reviewer would ask about. List no files.
4. `**Proof** on <head commit>:` with a short list. Each item names a check or scenario and what it
   showed on that commit. Write the commit hash bare so the host links it. Show a screenshot or a
   recording when a reviewer can see the change. Put long output the project requires in a collapsed
   `<details>` block.
5. A `**Risk:**` paragraph, only for a blocker the user accepted or when changed behavior could
   plausibly fail in a way that affects the reviewer's decision. Say when it happens, what the user
   meets and what prevents it. If you could not check it, say why. Never use bullets for a risk.
6. One ticket line: `Fixes <id>` for work this PR completes, `References <id>` for the rest.

Aim for a body a reviewer reads in a minute, about 200 words before collapsed evidence. Never drop a
blocker or a real risk to meet that.

Leave out generic worries, defects that existed before this change and lists of what you did not
try. Never write a "Not verified", "Gaps" or "Open" section. Cite a decision record only when the PR
changes it. Add no attribution or co-author lines for agents. Check the title and body for secrets
and private details.

## Publish and confirm

For a new PR, push only this task's changes to a new branch and open one PR against the intended
base.

To update an existing PR, add commits to its branch. Never force-push or rewrite its history.
Rewrite the title and body to match the new head. Keep accurate text a person wrote, correct wrong
facts and set the status by the rule above. Add a `**Draft:**` line when you turn a ready PR back
into a draft, and remove it once its blockers clear and before you mark the PR ready.

Read the PR back. Confirm that its base, head commit, status, title and body match what you sent. If
publication fails or a value differs, report what reached the host and what remains uncertain. Check
what exists before any retry.

Report the PR link and status, each write, every gap and how you handled it, and pending checks.
Stop without monitoring or merging.
