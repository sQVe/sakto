# ADR 0070: Freeze scoring rules before each run

**Date**: 2026-12-19\
**Status**: Accepted

## Context

Changing a rule to fit a known reply can turn a failure into a pass without improving the skill.

## Decision

Freeze scoring before testing. After a rule change, retain original grades and use rescored replies
only for diagnosis. Rerun affected regressions live under the revised rule. Independent comparisons
require fresh situations.

To correct a grading mistake under an unchanged rule, give a different grader only the original
blind evidence and rubric. Withhold the first decision, proposed correction and version labels. Use
the new blind decision even if it confirms the original grade. Preserve both grades and record the
reason. If no blind review is possible, leave the original grade in place.

## Consequences

Changing the standard costs another run. Correcting a misread observation does not.

## Alternatives considered

Applying a new rule to every saved reply still lets observed results shape that rule.
