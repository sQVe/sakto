# ADR 0033: Present visual evidence to the user

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A written report can miss a clipped label or a flicker during a transition.

## Decision

When the result is visible, capture it on the build being delivered. Inspect the evidence, show it
to the user and briefly explain what it demonstrates. When the change goes to a pull request, show
it there too, right under the lead.

If capture is unavailable, describe what you observed and why the artifact is missing. Missing
visual evidence alone does not establish a product failure or keep a pull request in draft.

## Consequences

Show before-and-after screenshots for a layout fix at the affected viewport. For an interaction or
animation, show a recording from a known starting state.

`pr` attaches the captures a conversation already has and takes new ones only when asked, because a
capture means running the product. A hand-made change can therefore reach review without a picture.
Uploads to a public repository are open to anyone, so captures show only made-up data.

## Alternatives considered

Providing only a file path leaves the user to find and interpret the evidence. Committing captures
would fill the repository with files that matter only during review.
