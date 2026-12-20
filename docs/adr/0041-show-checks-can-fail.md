# ADR 0041: Show that important checks detect violations

**Date**: 2026-12-17\
**Status**: Accepted

## Context

A check can pass even when the behavior it claims to protect is broken.

## Decision

For a regression test or a check for a new feature, see the expected failure before the change. For
an important law, show that its check catches a realistic violation in isolation.

## Consequences

An uninstall check should fail if broken code deletes an unrelated file in a temporary directory. A
setup error does not prove the check works.

## Alternatives considered

A passing run alone cannot distinguish a useful assertion from one that always passes.
