# ADR 0016: Distribute skills through a dedicated installer

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Different harnesses and accounts look for skills in different places. Even when a skill is
installed, a harness can hide its description from the model.

## Decision

Ship a small CLI with `sakto` to install, check, update and remove its skills.

Make `sakto check` read-only. For each profile it checks, verify the installed skills against the
checkout. Report problems separately from what the command could not verify, and suggest a fix for
each problem when there is one.

Leave harness settings out of the check, including those for the
[capabilities Sakto needs](./0062-align-harness-setup.md). Document how to set and confirm those by
hand.

## Consequences

Users get the same setup across machines. We need to track which files belong to `sakto` so updates
and removal preserve user files. A passing check does not show that an agent sees the skills.

## Alternatives considered

Personal dotfiles would tie setup to one environment. Putting installation in Stomme would make a
development tool responsible for distributing skills. Checking harness settings would find hidden
descriptions, but other tools own those formats and change them without notice.
