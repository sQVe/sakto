# ADR 0070: Freeze scoring rules before each run

**Date**: 2026-12-19\
**Status**: Accepted

## Context

Changing a rule to fit a known reply can turn a failure into a pass without improving the skill.

## Decision

Freeze scoring before testing. After a rule change, retain original grades and use rescored replies
only for diagnosis. Rerun affected regressions live under the revised rule. Independent comparisons
require fresh situations.

A grader can correct a mistake under an unchanged rule if the recorded evidence supports the
correction. Keep both grades and explain why the corrected grade counts.

## Consequences

Changing the standard costs another run. Correcting a misread observation does not.

## Alternatives considered

Applying a new rule to every saved reply still lets observed results shape that rule.
