# ADR 0068: Test unfamiliar requests separately

**Date**: 2026-12-19\
**Status**: Accepted

## Context

A skill can pass every example its author used to refine it and still fail on unfamiliar tasks.

## Decision

Keep known cases for regression checks. For a claim about unfamiliar requests, freeze the versions
before an independent author supplies new situations. Keep related requests in the same set. Freeze
scoring before running. Once results influence selection or editing, retire those cases from future
independent comparisons.

## Consequences

Fresh comparisons cost authoring time. A changed rubric can explain results, but selecting a version
under it requires fresh evidence.

## Alternatives considered

Hiding version labels from graders cannot make familiar examples new to the skill author.
