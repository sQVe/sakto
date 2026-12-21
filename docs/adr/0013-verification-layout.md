# ADR 0013: Group journeys and laws under `verification/`

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Contributors need a predictable place to find the behavior a project promises and how to check it.

## Decision

Keep setup, the journey index, evidence instructions and cleanup in `verification/README.md`. Add
`verification/journeys/` and `verification/laws/` when each has its first entry. Keep repeatable
skill comparisons in `verification/evals/`. Keep fixture projects in `verification/evals/fixtures/`
so several skills can share one. Each skill's suite in `verification/evals/skills/` owns its cases'
setup and checks, and `verification/evals/labs/` holds the simulated services they use. The runner
in `verification/evals/runner/` runs each trial in a sandbox, records evidence and writes
scorecards.

## Consequences

Unit tests stay beside their code. Link to existing integration and end-to-end suites where they
already live.

## Alternatives considered

Moving all tests into one tree would separate local tests from the code they explain.
