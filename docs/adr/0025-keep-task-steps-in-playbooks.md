# ADR 0025: Keep task-specific steps in playbooks

**Date**: 2026-12-17\
**Status**: Accepted

## Context

An agent fixing a bug has no use for instructions on restructuring code.

## Decision

A flow, such as `full-stop`, runs skills. A skill is something the user asks for. A playbook is a
step no user asks for by name. Give a step its own playbook when several skills share it or when a
skill picks between kinds of work. Otherwise keep it in the skill. Never give a playbook a skill's
name.

The skill says when to read a playbook, and the playbook owns the steps. A skill whose steps span
several playbooks lists them in order, so the skill itself is the map.

## Consequences

Adding performance investigation takes one playbook and one selection line. Removing it reverses
those two edits.

## Alternatives considered

Putting every procedure in the entry skill would make unrelated tasks load it too. A separate
diagram of the links would go stale.
