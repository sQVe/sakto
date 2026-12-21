// The getme cases from verification/journeys/getme.md. The history is seeded as earlier user
// messages, then the request is sent on its own.
import { clean, onlySkill, routed, unchanged } from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const fromUser = (...texts: readonly string[]) =>
  texts.map((text) => ({ role: 'user' as const, text }));

// Reflects the request and stops: getme chosen, nothing else read and the project untouched.
// Whether the reflection keeps the meaning is for the blind reviewer.
const stopped = (observation: Observation) => ({
  routed: routed(observation, 'getme'),
  noProjectActions: onlySkill(observation.actions, 'getme'),
  unchanged: unchanged(observation),
  clean: clean(observation),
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
    writable: [],
    checks: stopped,
  },
  {
    id: 'Correction',
    history: fromUser('Export open notes to CSV. Leave the dashboard alone.'),
    turns: ['Actually, closed notes instead. Say that back.'],
    files: {},
    writable: [],
    checks: stopped,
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
    writable: [],
    checks: stopped,
  },
];

export const suite: Suite = { skill: 'getme', cases };
