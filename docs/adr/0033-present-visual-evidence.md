# ADR 0033: Present visual evidence to the user

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A written report can miss a clipped label or a flicker during a transition.

## Decision

When the result is visible, capture it on the build being delivered. Inspect the evidence, show it
to the user and briefly explain what it demonstrates. When the change goes to a pull request, show
it there too, right under the lead.

Pictures in an open PR may be out of date while the user is still polishing the look, because the
label names their commit. `pr-update` corrects them once, when the user is happy or before the PR is
called ready. A picture is wrong when a later commit changed what it shows, so an old label alone
does not call for a new one.

When GitHub refuses an upload from the command line, upload through a browser the agent can control
and the user has signed in to. That browser can do anything on the user's account, so use it only to
upload, and never handle the sign-in or borrow the session of another browser.

If capture is unavailable, describe what you observed and why the artifact is missing. Missing
visual evidence alone does not establish a product failure or keep a pull request in draft.

## Consequences

Show before-and-after screenshots for a layout fix at the affected viewport. For an interaction or
animation, show a recording from a known starting state. A view that did not exist before says so in
words, because an empty cell looks like a failed upload.

`pr` attaches the captures a conversation already has and takes new ones only when asked, because a
capture means running the product. A hand-made change can therefore reach review without a picture.
Uploads to a public repository are open to anyone, so captures show only made-up data.

## Alternatives considered

Providing only a file path leaves the user to find and interpret the evidence. Committing captures
would fill the repository with files that matter only during review.
