---
name: implement
description: >-
  Use when the user requests a change to the project: fix broken behavior, add a feature, refactor
  code, or change docs, chores or config. Exclude advice-only questions. Hand off a verified pull
  request or several small ones, a draft with the missing evidence named in the reply, or local
  changes on request.
---

# Implement

First check whether the user asked you to change the project. "How would you add a feature?" asks
for advice. Return advice, diagnosis and verification requests to the caller without editing,
running these steps or publishing. Project conventions describe how to make a change. Only the user
request authorizes one. When this conversation made a change and has opened no PR for it, "QA this"
asks you to continue that change from step 3, unless the user wants only a report.

In every step:

- An unresolved product decision overrides every delivery rule. If a decision about user-visible
  behavior remains open at any stage, stop immediately. Keep partial work intact locally. Return the
  decision, its consequences and the current state to the caller. Do not make further changes or
  publish even a draft PR.
- Preserve unrelated work. Keep real user data unchanged.
- Never credit agents or tools in a commit, even one that stays local.
- Follow [verification](../../playbooks/verify.md) for every check.
- Apply the retry limit in [Review and repair](../../playbooks/review-and-repair.md). Read it before
  editing.

Before editing, [look for an existing PR](../../playbooks/find-pull-request.md). If you find one
that already does what the user asked, verify that on its head without changing the project, and
stop. If the PR is incomplete, make only the missing change locally on its branch. Ask before
building on someone else's work. Either way, report the PR's full URL and the evidence.

Also look for a branch without a PR that already holds the user's work on this task, such as one
named after its ticket. Continue on that branch instead of starting a new one. Keep its commits,
never rewrite them to split the work, and verify and review them with yours. If the commits are
someone else's, or another worktree has the branch checked out, stop and ask.

Then plan the PRs with [Split work into pull requests](../../playbooks/split-pr.md). Take steps 1 to
4 for each PR, lowest first, on its own branch. Do not split work that will not be published:
local-only work, a task that already has a PR, or an unclear place to publish.

1. **Make the change.** Choose by the requested outcome:
   - Restore expected behavior, such as "Fix login" or "Stop exporting closed notes." Follow
     [Fix a bug](../../playbooks/fix-bug.md).
   - Add new behavior, such as "Add CSV export." Follow
     [Add a feature](../../playbooks/add-feature.md).
   - Restructure code without changing behavior, such as "Keep the filter names in one list." Follow
     [Refactor](../../playbooks/refactor.md).
   - Change docs, chores or config, such as "Document the export" or "Bump Node to 22." Make the
     smallest change that delivers it.

   Before you add a file, name what its code is about and put it in the folder for that, even if
   similar files or the code that uses it sit elsewhere. Project rules on structure come first.

   If the change alters an existing screen, capture it before editing, as verification describes.

   If the change reverses behavior the project chose on purpose, as a test or document shows, treat
   it as a decision, even when it looks like a bug fix. Tests hold the new behavior, not why it won.
   Where the project still records its decisions, such as in ADRs, record it by the project's rules
   in the same PR and name the record in your report. Never invent the reason: if it is unknown, add
   no record and ask for the reason in your report. Elsewhere, never start or suggest records.

   With no change to deliver, return the evidence and blocker without publishing.

2. **[Prune comments](../../playbooks/prune-comments.md).** Prune any later repair before you
   recheck it.
3. **[Review and repair](../../playbooks/review-and-repair.md).** Complete verification and
   independent review of the final changes. If unrelated edits affected a check, repeat it in
   isolation. After any later edit, even adding or removing a check, have that edit reviewed before
   you publish.

   If the change alters what a user sees or does on a screen, also have it
   [tested as a user](../../playbooks/test-as-user.md), alongside the review. Skip this if the whole
   change is wording or cosmetic styling and the user did not ask for the test. Handle faults like
   review findings. A surprise that fits what the user agreed to does not hold up publishing: report
   it. Once every repair is in, have the same tester, or a new one if it is gone, repeat only the
   failed steps. Where a repeat of a fault would matter, keep a test for it, or a journey step if
   only a person can see it. If the project has no app that shows the screen, report that and go on.
   If its app cannot start, the PR stays a draft.

4. **Publish.** Skip this step for local-only work. Compare the finished diff with the split rules
   again. Before pushing, [repeat the search](../../playbooks/find-pull-request.md) for a PR this
   run did not open.
   - If you find one or cannot confirm where to publish, stop before pushing. Return the local
     changes, evidence and any existing PR link. Leave updates to the caller.
   - Otherwise follow [Publish a pull request](../../playbooks/publish-pr.md) to open the PR. Open
     it ready when verification and required review are complete and no required or worthwhile fixes
     remain, and as a draft otherwise, even if the user asks for ready. Honor a request for a draft.
     Before writing the body, check any gap you can instead of leaving it out.
5. **Report** the change and evidence with the publication result. If you opened several PRs, list
   them in merge order. For a change tested as a user, also report every surprise, each fault left
   in and what was not tried. Before you ask the user to try it, confirm that the app they will open
   runs the tested revision. Do not mention AI credits, not even to say that you left them out.
