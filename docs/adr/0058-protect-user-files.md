# ADR 0058: Refuse installation conflicts

**Date**: 2026-12-18\
**Status**: Accepted

## Context

A skill name may already belong to another tool. Users may also edit installed files.

## Decision

Track which files `sakto` installed and whether they changed. Before writing, stop and report local
edits and missing files in installed skills the checkout still has. Skip and report a new skill
whose folder name an unrelated folder or another tool's link already uses. Removing a skill deletes
only unchanged files owned by `sakto`, and counts its missing files as removed.

## Consequences

If Fyr owns `full-send`, Sakto leaves it alone and installs the other skills. The user must resolve
that conflict before `full-send` installs.

## Alternatives considered

Replacing a whole directory by name could erase unrelated work.
