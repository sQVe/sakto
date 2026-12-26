# ADR 0082: Stack dependent PRs with gh stack

**Date**: 2026-12-21\
**Status**: Accepted

## Context

Work often builds on a PR that is still open. Opened against `main`, the later PR repeats the
earlier diff, and a reviewer cannot tell which change is new. Small PRs that build on each other are
easier to review than one large PR.

## Decision

Open a PR whose work builds on another open PR against that PR's branch, and link the two with
`gh stack`. Sakto expects the `github/gh-stack` extension to be installed. Without it, the agent
still opens the PR against the lower branch and tells the user how to install it.

## Consequences

Each PR in a stack shows only its own change, and GitHub shows the order. Linking can mark draft PRs
ready, so the agent restores each PR's status afterwards. When a lower PR changes or merges,
`pr-update` rebases the PR the user names with plain Git. `gh stack sync` needs a stack tracked
locally, which `gh stack link` doesn't create, and it pushes every branch in the stack.

A bare `pr-feedback` covers the open stack because the checked-out branch can have no feedback while
lower PRs still need fixes. Naming individual PRs limits writes to them. Merging lower branches into
selected upper branches preserves the stack's ancestry without a force-push.

## Alternatives considered

Leaving the stacking tool to each project keeps Sakto smaller, but agents would keep opening
dependent PRs against `main`. Naming the lower PR in the body without changing the base keeps the
repeated diff.
