# ADR 0065: Bind replay to the reviewed evidence

**Date**: 2026-12-18\
**Status**: Accepted

## Context

A saved verdict can outlive the trial or grading rules that justified it.

## Decision

Apply a saved review only to the exact evidence and grading rules it covered. Preserve the original
records when grading them again. Include the shared grading revision in each case's rubric hash so a
rule change invalidates old assignments before replay applies the new rule.

## Consequences

A mismatch leaves the result unscored. Changed evidence needs a fresh review. Reproducing older
results can require the archived reader that understands them.

## Alternatives considered

Matching reviews by case name would let one repeat inherit a verdict from another.
