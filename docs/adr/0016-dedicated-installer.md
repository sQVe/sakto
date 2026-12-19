# ADR 0016: Distribute skills through a dedicated installer

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Different harnesses and accounts look for skills in different places. Even when a skill is
installed, a harness can hide its description from the model.

## Decision

Ship a small CLI with `sakto` to install, check, update and remove its skills.

Make `sakto check` read-only. For each profile it checks, verify the installed skills and the
effective settings for the [capabilities Sakto needs](./0062-align-harness-setup.md). Report missing
capabilities separately from those the command could not verify. Suggest commands the user can run
to fix each problem when available.

## Consequences

Users get the same setup across machines. We need to track which files belong to `sakto` so updates
and removal preserve user files.

## Alternatives considered

Personal dotfiles would tie setup to one environment. Putting installation in Stomme would make a
development tool responsible for distributing skills.
