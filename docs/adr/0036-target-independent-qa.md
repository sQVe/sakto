# ADR 0036: Use independent QA for screens and evidence gaps

**Date**: 2026-12-17\
**Status**: Accepted

## Context

Repeating a proven journey costs time while a different outcome may still be untested. Screens are
different: authors who ran automatic checks, a code review and their own browser session still
handed over text that got lost, keys that did the wrong thing and lists that broke when scrolled.
Fresh testers found faults of that kind within minutes.

## Decision

Have an agent who did not implement the change test every change to what a user sees or does on a
screen, unless it is only wording or cosmetic styling. Pick the tester with the same model rule as
independent review ([ADR 0034](./0034-review-behavior-changes.md)): user-named, else user settings
([ADR 0052](./0052-personal-preferences.md)), else a model made by another company where the harness
offers one (not another size or tier of the lead's own, or another account for the same models),
falling back to a fresh agent on the lead's own model with disclosure in the reply. The tester
judges the user's goal and treats the author's description as a claim. Told that a key works a
certain way, a tester does not question it. The tester also reports surprises that match the
description, because the user decides on design.

Elsewhere, name the required behavior the evidence leaves unverified and ask such an agent to
exercise only that.

Test once, then repeat only the failed steps. A fixed number of rounds becomes a target
([ADR 0035](./0035-focus-follow-up-checks.md)).

## Consequences

Each screen change costs one more agent and several minutes. The user is no longer the first person
to try it. Taste still needs the user. Only `implement` starts this test by itself. A repair made
for review feedback or a failing check does not.

Without a screen, a recording of a successful check needs no repeat run. A sign-in shown in Chromium
leaves Safari unverified. If nobody can run Safari, say so.

## Alternatives considered

A longer checklist for the author is cheaper, but the author already knows how the change is meant
to work and tests that.

Assigning a separate tester to every journey duplicates checks that already prove the outcome.
Command output and APIs have shown no need for more than closing gaps.
