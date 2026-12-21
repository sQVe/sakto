# ADR 0083: Keep the state of a filing in Linear

**Date**: 2026-12-21\
**Status**: Accepted

## Context

Splitting a design creates a parent, several tickets and the links between them. An interruption can
leave part of the set behind. The user may also rename, move or cancel a ticket before the retry. A
retry must add only what is missing, from any machine.

## Decision

Let the tickets themselves record what was filed. The parent holds a reference for the design, the
number of slices and a folded copy of the agreed design. Each slice holds the same reference and its
own number. A retry reads the set from Linear, shows what is missing and adds it once the user
agrees. After filing, the copy in Linear is the design that counts.

The parent lists neither its slices nor any acceptance. Linear already shows the child tickets, and
each check belongs to the slice that completes it.

## Consequences

A renamed ticket keeps its reference, and a session on another machine can finish the set. The user
confirms once more after an interruption, because the agent works out the missing slices again.
Every ticket carries a short reference line that people can ignore. Someone who deletes that line
can cause a duplicate. Search matches loosely, so the agent must read a match before trusting it.

## Alternatives considered

A local state file maps slices to tickets exactly, but it is lost with the checkout and misses every
change made in Linear. Matching on titles needs no reference and breaks on the first rename. Listing
the slices in the parent would spare the extra confirmation, but it repeats what Linear shows and
goes out of date.
