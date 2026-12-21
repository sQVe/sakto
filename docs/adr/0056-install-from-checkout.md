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

`sakto install` without skill names records in `.sakto.json` that the folder takes every skill.
Version 2 of `.sakto.json` holds that record. A version 1 manifest reads as chosen skills. Naming
skills keeps that record as it is. `sakto update` updates the skills a folder already has and skips
any the checkout no longer holds. For a folder that takes every skill, it also adds skills new to
the checkout. After a merge or fast-forward into `main`, a `post-merge` hook runs it for each skill
folder in the agents' usual home locations that holds a `.sakto.json`. The hook skips the update
when the checkout has uncommitted changes. Other branches never update installed skills.

## Consequences

Users choose which skills each folder gets, and pulling `main` keeps them current. A folder that
took every skill gets new skills on the next pull, except one whose name another folder there
already uses or whose source is invalid. The update skips and reports those. A folder with chosen
skills needs an explicit install for a new skill, and each update names the skills it leaves out. A
folder installed before the record existed counts as chosen until `sakto install` runs on it without
skill names. A skill removed from `main` stays installed until the user removes it. A checkout older
than the manifest it finds stops before writing. Each machine updates when its checkout pulls
`main`. A rebase pull does not run the hook.

## Alternatives considered

Live links to the checkout would expose unfinished edits immediately. Installing every skill after a
pull would undo a folder's chosen subset. Treating a folder that holds every current skill as taking
all of them would guess the user's choice. A timer that pulls `main` would update machines nobody is
watching.
