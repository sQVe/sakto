# ADR 0065: Bind replay to the reviewed evidence

**Date**: 2026-12-18\
**Status**: Accepted

## Context

A saved verdict can outlive the trial or grading rules that justified it.

## Decision

Apply a saved review only to the exact evidence and grading rules it covered. Preserve the original
records when grading them again. Record the grading revision, case hash and skill bundle hash with
each scorecard, so a rule, case or skill change makes the scorecard stale.

## Consequences

A mismatch leaves the result unscored. Changed evidence needs a fresh review. Reflowing a case file
keeps a scorecard current, but changing its wording does not. Reproducing older results can require
the archived reader that understands them.

A grade covers the trial record, not the picture files saved beside it, so replacing a picture after
grading goes unnoticed. The files stay on the machine that ran the trial, where that is not a
realistic risk.

## Alternatives considered

Matching reviews by case name would let one repeat inherit a verdict from another.
