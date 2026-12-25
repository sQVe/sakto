# ADR 0074: Answer review threads on the PR

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Reviewers need to know what happened to their comments. Some repositories block a merge until every
conversation is resolved.

## Decision

An open thread means someone still has to act on it. Reply on each review thread the agent handles
and resolve it, whether it was fixed, declined or answered and whether a bot or a person opened it.
Resolve a fixed thread only after the fix commit is on the PR. Leave a thread open only when it
needs the user's decision. That holds back no unrelated fix. Tell the user which declined comments
came from a person. One of those holds a `full-send` merge, so the person can still object.

When a fix changes something a reader or user can see, show it in the reply. For a screen, reuse a
picture the PR's body already has. Show output and other text before and after as text. Otherwise
describe the change.

## Consequences

A reviewer sees "Fixed in 1a2b3c4." on a fixed thread, with any visible change under it, and a short
reason on a declined one. A reviewer who disagrees with a decline has to reopen the thread. A reply
about a changed look often has no before picture, because the body compares with the base and not
with the reviewed commit.

## Alternatives considered

Uploading pictures for each reply would need a signed-in browser, because `gh` cannot attach a file
to a thread reply.

Replying without resolving would stall merges on repositories that require resolved conversations.
Posting nothing would leave reviewers to diff the PR to learn what changed. Leaving declined threads
open for the reviewer would hide the ones that need action, and a bot may never close its own.
