# ADR 0078: Keep one case file per skill

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Every skill needs [repeatable evals](./0067-require-live-skill-evidence.md), but only `investigate`
has a registered suite. The other skills have journeys of varying shape, and nothing stops a skill
from shipping without cases.

## Decision

Give each skill one case file at `verification/journeys/<skill>.md`. A skill may make its cases
runnable with a suite at `verification/evals/skills/<skill>.ts`, with the name in camelCase, run by
`pnpm run evals run <skill>`. The suite lists the same cases as the tables in the case file, carries
each table's request in its prompt and adds setup, turns and automatic checks. A skill without a
suite, such as a reply-only skill, is judged by hand from live transcripts, as
[ADR 0071](./0071-scale-skill-checks.md) allows. The repository check fails for a directory under
`skills/` without a case file, and for a suite that disagrees with its case file. Each file holds
one of two kinds of cases.

- Conversation cases give the prompt, prior messages, expected decision, forbidden actions and
  rubric.
- Editing cases give the fixture, the paths the agent may change and an outcome check that does not
  rely on the agent's report.

Keep each rubric in the case file. The suite holds only what the runner needs.

## Consequences

Adding a skill means writing its cases first. The repository check proves offline that the case file
and suite agree. For a skill with a suite,
[the scorecard gate](./0079-gate-skills-on-committed-scorecards.md) shows that the current version
passed them live. A reviewer judges whether the cases are complete.

## Alternatives considered

Requiring a fully automated check for every case before writing it would delay the first useful
examples. Requiring a suite for every skill pushes reply-only skills toward brittle checks on
wording. Moving cases into TypeScript would make them harder to read and tweak.
