# ADR 0062: Align harness setup for shared skills

**Date**: 2026-12-18\
**Status**: Accepted

## Context

[Skill discovery](./0002-discover-skills-by-description.md) depends on the model seeing each
description. In our Codex CLI trial, the default catalog showed only names and paths.

## Decision

Define the capabilities shared skills need and document how to enable them in each harness. For
discovery, expose skill descriptions and allow automatic selection. For execution, let the agent
read linked guidance and run project checks within the user's permissions.

Ask before changing user settings. If a capability is unavailable, report the gap.

Warn about skills a harness bundles, because they compete with Sakto's when the agent picks one.
Sakto works with them on and some users want them, so a warning never counts as a missing
capability.

## Consequences

Compare the same skills and tasks with these capabilities enabled. Record the model, effort and
remaining differences. `sakto check` reads settings that other tools own, so it reports a setting it
cannot read as unverified instead of guessing. Test default settings separately to learn what users
encounter before setup.

## Alternatives considered

Global routing rules could compensate for hidden descriptions, but would duplicate selection
criteria and affect harnesses that already expose descriptions. Failing the check on bundled skills
would push users to turn off skills they use.
