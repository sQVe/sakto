# ADR 0035: Fix only valid and valuable findings

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Starting a fresh review after every fix can keep a change open indefinitely, and each repair to
written guidance can open new cases, so findings never run out. A fix can also add more complexity
than the bug is worth: leaving an obscure bug can be better than a large refactor.

## Decision

Fix a finding only if it is valid and valuable. It is valid when its trigger and consequence are
shown. It is valuable when its likely harm outweighs the smallest fix and the complexity that fix
leaves behind. The effort of writing the fix does not count, because code is cheap to write. Decide
yes now or no for good, with no backlog.

Explicit requirements are always met. Serious harm, such as a security hole or permanent data loss,
is fixed or returned to the user, however rare or costly. A reviewer notes when a trigger is rare
and reports a finding even when its fix looks costly, because the author or user makes that choice.
A PR may be ready with a known bug left in on purpose, as long as the agent tells the user about it
and why.

Check each repair and the behavior it affects. Consider another broad review only if the repair
substantially expands the scope. When only a platform setting can prevent a failure, such as a race,
narrow the claim and report the risk instead of adding steps. A fix that would change a decision the
user agreed to stops for the user.

## Consequences

Known bugs can reach `main`, and the user learns of each from the agent's report. A branch rule that
requires resolved conversations can still hold a merge until the reviewer closes them. Stop
reviewing once no required or worthwhile fix remains and the affected behavior passes.

## Alternatives considered

Fixing every regression and structural problem is simpler to follow but can leave the code worse. A
backlog delays the same decision and lets findings pile up. Severity scores add a scale to argue
about without settling whether a fix is worth it.

Requiring a round with zero findings lets unrelated suggestions restart the review. A fixed round
budget becomes a target: agents spend every round it allows. Stopping when a round raises as many
findings as it fixes halts a normal repair that reveals one new bug, yet misses slow growth.
