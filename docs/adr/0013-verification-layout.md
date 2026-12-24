# ADR 0013: Group skill evaluations under `verification/evals/`

**Date**: 2026-12-17\
**Status**: Accepted

## Context

[Shared ADR 0049](../stomme/shared/adr/0049-verification-folder.md) places journeys, laws and
`verification/README.md` under `verification/`. `sakto` also needs a predictable place for
repeatable skill evaluation fixtures, suites, runner code and committed scorecards.

## Decision

Keep repeatable skill evaluations in `verification/evals/`: shared fixture projects in
`verification/evals/fixtures/`, optional per-skill suites in `verification/evals/skills/`, the
sandbox runner in `verification/evals/runner/`, and committed scorecards in
`verification/evals/results/`.

## Consequences

Unit tests for the installer stay beside their code, and several skills can share one fixture
project without duplicating it.

## Alternatives considered

Moving all tests into one tree would separate local tests from the code they explain. Keeping
fixtures inside each skill's suite would duplicate shared projects.
