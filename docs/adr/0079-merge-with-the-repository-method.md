# ADR 0079: Merge with the repository's method

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Repositories differ in how they merge: a merge queue, one allowed method, or several.

## Decision

`full-send` uses the merge queue when the base branch requires it. Otherwise it uses the only
allowed method, or the method that recent merges into the base used. With no such history, it
returns `blocked` and names the allowed methods. It never bypasses a branch rule and never turns on
auto-merge. It stops when GitHub reports the PR merged and gives the merge commit.

## Consequences

A PR that this run queued keeps `full-send` monitoring until GitHub confirms the merge. A PR this
run queued that GitHub closes as merged ends the run as merged, not blocked. A project's convention
decides squash or merge commits, not the skill.

## Alternatives considered

Always squashing would override projects that keep merge commits. Auto-merge would let GitHub merge
after the run handed back, with nobody checking the head.
