# ADR 0056: Install explicitly from a local checkout

**Date**: 2026-12-18\
**Status**: Accepted

## Context

Editing a skill during development should leave installed workflows unchanged. Rerunning the
installer for every skill folder after each pull is easy to forget, and skills then fall behind
`main`.

## Decision

Run `sakto install` from the local checkout on each machine. Run it again to update the
installation. Repeating it with unchanged inputs has no effect.

`sakto update` updates only the skills a folder already has and skips any the checkout no longer
holds. After a merge or fast-forward into `main`, a `post-merge` hook runs it for each skill folder
in the agents' usual home locations that holds a `.sakto.json`. The hook skips the update when the
checkout has uncommitted changes. Other branches never update installed skills.

## Consequences

Users choose which skills each folder gets, and pulling `main` keeps them current. A new skill still
needs an explicit install, and a skill removed from `main` stays installed until the user removes
it. Each machine updates when its checkout pulls `main`. A rebase pull does not run the hook.

## Alternatives considered

Live links to the checkout would expose unfinished edits immediately. Installing every skill after a
pull would undo a folder's chosen subset. A timer that pulls `main` would update machines nobody is
watching.
