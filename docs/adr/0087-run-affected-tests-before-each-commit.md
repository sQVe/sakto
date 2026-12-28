# ADR 0087: Run only affected tests before each commit

**Date**: 2026-12-28\
**Status**: Accepted

## Context

Agents work here under several harnesses. A check that lives in one harness does not run for the
others, so the local check belongs in a Git hook. Running every test in that hook makes even a
documents-only commit wait. When several agents commit at once, the full runs overload the machine
and tests fail on their time limit instead of on a fault. CI runs the full check on each PR, and
`main` requires it to pass.

## Decision

Git pre-commit and pre-merge-commit hooks check a temporary copy of the staged files. They run every
check except the tests, then only the tests the staged changes affect. Vitest finds those through
imports.

Some tests read files or start programs instead of importing them. The hook maps those files to
their tests. A file that no pattern in the hook covers runs every test, so forgetting one costs time
instead of hiding a failure.

The merge hook matches because a merge can break code that passed on both sides. It compares the
result with the current branch, so it tests what the merge brings in.

Agents still run the full check before they finish a change.

## Consequences

A documents-only commit runs no tests. Unstaged edits and ignored files still cannot hide a broken
commit. A test that starts to read a file another pattern covers needs a change to the hook. Until
then, only the full check catches that failure. Tests get a longer time limit, so a busy machine
does not fail them, and a hung test takes longer to report.

## Alternatives considered

The full check before each commit catches more before a push, but repeats work that CI requires
anyway. Vitest's `--changed` finds the files itself, but follows imports only and accepts no extra
files. Checking only staged files skips the type check. A harness hook covers one harness only.
