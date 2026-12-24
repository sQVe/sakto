# ADR 0043: Use one verification playbook across workflows

**Date**: 2026-12-17\
**Status**: Accepted

## Context

An investigation and a fix may need to exercise the same behavior.

## Decision

The task playbook names the outcome to prove. One shared playbook helps agents find, create and use
the [project's own verification guidance](../stomme/shared/adr/0048-project-owned-verification.md)
to choose and run checks, present evidence and identify gaps.

## Consequences

Without a project guide, use existing tests and documented commands to check the requested behavior.
Report anything that remains unverified.

## Alternatives considered

Separate verification procedures could disagree on what counts as proof.
