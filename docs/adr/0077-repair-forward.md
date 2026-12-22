# ADR 0077: Repair a PR without weakening checks

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A PR the user names may hold another author's commits. A failing check is easiest to pass by making
it check less.

## Decision

Rebasing and force-pushing are allowed. Push with `--force-with-lease`, and never drop or rewrite
another author's commits. Never skip a test, raise a timeout, edit CI configuration or loosen a
check to make it pass. Fix the cause or return `blocked`.

## Consequences

Stacks and PR branches can be rebased onto their base and kept current. `full-stop` is the
exception: it never brings in the base branch, and a merge conflict returns `blocked`, since the
user chose the PR to merge as it stands. A PR that cannot be repaired without a weaker check or
another author's commits being changed returns `blocked` with the evidence.

## Alternatives considered

Banning force-pushes protects other authors' work but rules out rebasing a stack after its lower PR
changes. The lease and the rule against touching other authors' commits protect that work instead.
Loosening a check would report a ready PR whose proof no longer covers the behavior.
