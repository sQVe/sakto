# ADR 0078: Keep one case file per skill

**Date**: 2026-12-20\
**Status**: Accepted

## Context

Every skill needs [repeatable evals](./0067-require-live-skill-evidence.md), but only `investigate`
has a registered suite. The other skills have journeys of varying shape, and nothing stops a skill
from shipping without cases.

## Decision

Give each skill one case file at `verification/journeys/<skill>.md`. Make its cases runnable with a
suite at `verification/evals/skills/<skill>.ts` (the skill name in camelCase), run by
`pnpm run evals run <skill>`. The suite lists the same cases as the tables in the case file and adds
their setup, turns, simulated services and automatic checks. The repository check fails for a
directory under `skills/` without a case file. Each file holds one of two kinds of cases.

- Conversation cases give the prompt, prior messages, expected decision, forbidden actions and
  rubric.
- Editing cases give the fixture, the paths the agent may change and an outcome check that does not
  rely on the agent's report.

Keep each rubric in the case file. The suite holds only what the runner needs. A failed automatic
check fails the trial even when the blind reviewer passes it, so automatic checks test only what the
trace and the final state show: actions, routing, files, refs and published records. Whether a reply
means the right thing stays with the reviewer. A routing check passes in a trial where the skill is
not installed, so a baseline is scored on its outcome. A routing case can end the session when the
agent selects a named skill, before that skill's guidance arrives. An automatic check scores only
what the observer can attribute. Where a skill and its caller share one session, the reviewer judges
the stopping point. Evidence of a read or lookup comes from what the simulated service served, not
from the request.

## Consequences

Adding a skill means writing its cases first. The check proves that the case file and suite list the
same cases and, through [the scorecard gate](./0079-gate-skills-on-committed-scorecards.md), that
the current version passed them live. A reviewer judges whether the cases are complete.

## Alternatives considered

Requiring a fully automated check for every case before writing it would delay the first useful
examples. Moving cases into TypeScript would make them harder to read and tweak.
