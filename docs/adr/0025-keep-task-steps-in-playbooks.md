# ADR 0025: Keep steps and shared rules in playbooks

**Date**: 2026-12-17\
**Status**: Accepted

## Context

An agent fixing a bug has no use for instructions on restructuring code.

## Decision

A flow, such as `full-stop`, runs skills. A skill is something the user asks for. A playbook holds
steps or rules for skills to follow, and no user asks for one by name. Give a step its own playbook
when several skills share it or when a skill picks between kinds of work. Otherwise keep it in the
skill. Give a rule its own playbook when several playbooks need it, and link it from each step where
it applies. A rule that changes only one step stays as a sentence in that step's playbook. Never
give a playbook a skill's name.

The text that links a playbook says when to read it, and the playbook owns the steps or rules. A
skill whose steps span several playbooks lists them in order, so the skill itself is the map.

Check for copied passages automatically. Require independent review for shared procedures expressed
in different words and for the choice of what belongs in a skill. A length limit would miss short
copies and penalize distinct steps that belong together.

## Consequences

Adding performance investigation takes one playbook and one selection line. Removing it reverses
those two edits.

## Alternatives considered

Putting every procedure in the entry skill would make unrelated tasks load it too. A separate
diagram of the links would go stale.
