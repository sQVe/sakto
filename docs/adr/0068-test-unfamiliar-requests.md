# ADR 0068: Test unfamiliar requests separately

**Date**: 2026-12-19\
**Status**: Accepted

## Context

A skill can pass every example its author used to refine it and still fail on unfamiliar tasks.

## Decision

Keep known cases for regression checks. For a claim about unfamiliar requests, freeze the versions
before an independent author supplies new situations. Keep related requests in the same set. Freeze
scoring before running. Once results influence selection or editing, retire those cases from future
independent comparisons. If no version improves on the no-skill baseline, make no change.

## Consequences

Fresh comparisons cost authoring time. After a rubric change, reuse known cases for
[new live regression checks](./0067-require-live-skill-evidence.md). An independent selection under
the revised rubric requires fresh situations.

## Alternatives considered

Hiding version labels from graders cannot make familiar examples new to the skill author.
