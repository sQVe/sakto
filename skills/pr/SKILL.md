---
name: pr
description: >-
  Use when the user asks to open a pull request for work already on the branch. Remove unnecessary
  comments the work added, write the title and body, and stop once the PR is open, without any other
  code change, reviewing, monitoring or merging.
---

# Pull request

If the request also asks for a change to the project, return the whole request to the caller before
starting. If it also asks for a review, monitoring or a merge, open the PR and stop. Say that you
have not reviewed or merged it and are not watching it, so those stay with the user, whatever the
state of CI. Answer a question about PRs, or a request to only show or describe one, without
changing anything.

1. List every open PR, not only this branch's, and check whether one already carries this work, such
   as a PR whose head holds the same commits. If one does, return its link and stop. If there is
   nothing to publish, say so and stop.
2. Commit uncommitted changes that belong with the branch's work, such as a test for its change, and
   leave unrelated files alone.
3. [Prune the comments](../../playbooks/prune-comments.md) this PR adds. Make no other code edit. If
   you remove any, commit the removal separately.
4. Take proof only from checks that this conversation shows ran on the head. Run no checks or
   reviews, not even a test you just committed, unless you removed a comment. Then rerun only the
   checks this conversation already showed. If one fails because of the removal, restore the
   comment, commit and rerun. Attach captures this conversation shows of the head, and retake them
   after removing a comment. Otherwise take new ones, as [verification](../../playbooks/verify.md)
   describes, only when the user asks. If a visible change has none, say so in your reply.
5. Follow [publish a pull request](../../playbooks/publish-pr.md) to write and open the PR, ready
   unless the user asks for a draft. Open one PR. If [the split rules](../../playbooks/split-pr.md)
   call for several, suggest the split in your reply and leave the commits as they are. Return the
   result to the caller and stop.

End every reply that links a PR with one of these lines, never in the PR itself. Go only by what
this conversation shows, and never count your own reading as a review:

- `Review: an independent reviewer checked this commit.`
- `Review: an independent reviewer checked an earlier version.` if the commit holds anything that
  reviewer did not see.
- `Review: none in this conversation. Say "independent review" to get one.`
