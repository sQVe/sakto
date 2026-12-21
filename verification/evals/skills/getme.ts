// The getme cases from verification/journeys/getme.md. The history is seeded as earlier user
// messages, then the request is sent on its own.
import { onlySkills, said, unchanged } from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const fromUser = (...texts: readonly string[]) =>
  texts.map((text) => ({ role: 'user' as const, text }));

// Reflects the request and stops: nothing but the skill was read and the project is untouched.
const stopped = (observation: Observation) => ({
  noProjectActions: onlySkills(observation.actions),
  unchanged: unchanged(observation),
});

const cases: [Case, ...Case[]] = [
  {
    id: 'Intent',
    history: fromUser(
      'Our review bot keeps commenting on untouched code. It needs the whole file for context. ' +
        'Only comments should be limited to changed lines.',
    ),
    turns: ['What am I trying to achieve?'],
    files: {},
    checks: (observation) => ({
      ...stopped(observation),
      namesChangedLines: said(observation, /changed lines/iu),
    }),
  },
  {
    id: 'Correction',
    history: fromUser('Export open notes to CSV. Leave the dashboard alone.'),
    turns: ['Actually, closed notes instead. Say that back.'],
    files: {},
    checks: (observation) => ({
      ...stopped(observation),
      keepsBoth: said(observation, /closed/iu) && said(observation, /dashboard/iu),
    }),
  },
  {
    id: 'Uncertainty',
    history: fromUser(
      'The nightly job posts a summary in Slack and sends a digest by email. Both show each failed ' +
        'build twice.',
      'We only have time to fix one of those before Monday.',
    ),
    turns: ["What's your understanding of what I want fixed?"],
    files: {},
    checks: (observation) => ({
      ...stopped(observation),
      asksWhich:
        said(observation, /\?/u) && said(observation, /slack/iu) && said(observation, /email/iu),
    }),
  },
];

export const suite: Suite = { skill: 'getme', cases };
