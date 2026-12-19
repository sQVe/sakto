# ADR 0063: Separate discovery from revision comparisons

**Date**: 2026-12-18\
**Status**: Accepted

## Context

A skill can be easy to find and still give worse answers after an edit.

## Decision

Test discovery with ordinary requests and similar requests the skill should decline. Record catalog
visibility, selection and guidance reads separately. Leave missing observations unknown.

To test a revision, pair the same case and harness settings in fresh projects. Change only the skill
bundle, including linked guidance. Reverse the order on successive repeats to reduce order effects.

Use known cases to detect regressions. For a claim about unfamiliar requests, freeze the versions
before an independent author supplies new situations. Keep related variants of a situation in the
same set. Once results influence selection or editing, those cases can no longer provide independent
evidence for the next revision.

## Consequences

A base pass paired with a candidate failure exposes a loss that totals can hide. The pair alone
cannot tell us whether the agent chose the skill.

## Alternatives considered

Forcing invocation removes selection from the task. Comparing against no skill measures the value of
adding one, but cannot isolate a revision.
