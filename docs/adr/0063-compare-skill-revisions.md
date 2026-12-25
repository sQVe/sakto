# ADR 0063: Separate discovery from revision comparisons

**Date**: 2026-12-18\
**Status**: Accepted

## Context

A skill can be easy to find and still give worse answers after an edit.

## Decision

Test discovery with ordinary requests and similar requests the skill should decline. Record catalog
visibility, selection and guidance reads separately. Leave missing observations unknown.

Start every trial in a fresh session. Isolate projects and profiles between trials whenever tools,
memory, or installed skills can carry state across sessions. A reply-only check with tools and
memory disabled and an explicitly supplied catalog needs no project or profile setup.

To test a revision, pair the same case and harness settings, including model, effort, simulator and
launch instructions. Keep them fixed on retries. Change only the skill bundle, including linked
guidance. Reverse the order on successive repeats to reduce order effects.

Include a run without the skill in [fresh comparisons](./0068-test-unfamiliar-requests.md) to
measure what installation adds. Pair it with the same harness settings. Compare the candidate
directly with the current version to measure the effect of an edit.

## Consequences

A base pass paired with a candidate failure exposes a loss that totals can hide. The pair alone
cannot tell us whether the agent chose the skill. One pair also cannot separate the edit's effect
from run-to-run variation, so repeat a changed case before attributing it to the edit. A passing
repeat does not clear a loss.

## Alternatives considered

Forcing invocation removes selection from the task. A no-skill comparison alone cannot isolate a
revision.
