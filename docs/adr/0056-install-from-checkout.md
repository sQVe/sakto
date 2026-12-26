# ADR 0056: Install explicitly from a local checkout

**Date**: 2026-12-18\
**Status**: Accepted

## Context

Editing a skill during development should leave installed workflows unchanged. Rerunning the
installer for every skill folder after each pull is easy to forget, and skills then fall behind
`main`. Users want a skill folder to match the checkout without tracking which skills are new. A few
skills need a service, such as Linear, that many people do not use.

## Decision

Run `sakto install` from the local checkout on each machine. It installs for every agent it finds in
the home directory, or into one folder with `-d`. It makes each folder hold the skills in the
checkout: it adds new skills, updates changed ones and removes skills the checkout no longer holds.
Repeating it with unchanged inputs has no effect.

Leave a skill out by default only when it needs a service that many people do not use. `--with` adds
such an optional skill to a folder, and later runs keep it. `--without` removes it.

After a merge or fast-forward into `main`, a `post-merge` hook runs it for each skill folder in the
agents' usual home locations that holds a `.sakto.json`. The hook skips the run when the checkout
has uncommitted changes or is sparse. Other branches never change installed skills.

## Consequences

Pulling `main` keeps every folder in step with it. A new skill whose name another folder there
already uses is skipped and reported. A removed skill disappears on the next pull. A checkout with
no skills, or where an installed skill's folder lacks its entry, stops the run instead. Edits to its
files stop the run before anything changes, as do other [conflicts](./0058-protect-user-files.md).
Files the user added to a skill folder stay. Skills that are not optional cannot be left out. The
folder's record of installed skills is also the record of its choice, so an optional skill must be
requested once per folder. An installer that only understands an older manifest format stops before
writing. Each machine updates when its checkout pulls `main`. A rebase pull does not run the hook.

## Alternatives considered

Live links to the checkout would expose unfinished edits immediately. Letting each folder choose all
its skills made users install new skills by hand and tell new skills from old ones. Keeping removed
skills installed would leave folders out of step with `main`. A timer that pulls `main` would update
machines nobody is watching.
