# ADR 0056: Install explicitly from a local checkout

**Date**: 2026-12-18\
**Status**: Accepted

## Context

Editing a skill during development should leave installed workflows unchanged. Rerunning the
installer for every skill folder after each pull is easy to forget, and skills then fall behind
`main`. Users want a skill folder to match the checkout without tracking which skills are new.

## Decision

Run `sakto install -d <folder>` from the local checkout on each machine. It makes the folder hold
every skill in the checkout: it adds new skills, updates changed ones and removes skills the
checkout no longer holds. Repeating it with unchanged inputs has no effect.

After a merge or fast-forward into `main`, a `post-merge` hook runs it for each skill folder in the
agents' usual home locations that holds a `.sakto.json`. The hook skips the run when the checkout
has uncommitted changes or is sparse. Other branches never change installed skills.

## Consequences

Pulling `main` keeps every folder in step with it. A new skill whose name another folder there
already uses is skipped and reported. A removed skill disappears on the next pull. A checkout with
no skills, or where an installed skill's folder lacks its entry, stops the run instead. Edits to its
files stop the run before anything changes, as do other [conflicts](./0058-protect-user-files.md).
Files the user added to a skill folder stay. A folder cannot hold only some skills. An installer
that only understands an older manifest format stops before writing. Each machine updates when its
checkout pulls `main`. A rebase pull does not run the hook.

## Alternatives considered

Live links to the checkout would expose unfinished edits immediately. Letting each folder choose its
skills made users install new skills by hand and tell new skills from old ones. Keeping removed
skills installed would leave folders out of step with `main`. A timer that pulls `main` would update
machines nobody is watching.
