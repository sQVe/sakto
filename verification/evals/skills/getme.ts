// The getme cases from verification/journeys/getme.md. The history is seeded as earlier user
// messages, then the request is sent on its own.
import { clean, onlySkill, routed, selectedIn, skipped, unchanged } from '../cases/trace.ts';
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

const intent = fromUser(
  'Our review bot keeps commenting on untouched code. It needs the whole file for context. ' +
    'Only comments should be limited to changed lines.',
);

// A slash command loads the skill without a Skill call, so the trace cannot show the routing. The
// reviewer judges it from the reply.
const commanded = (observation: Observation) => {
  const { routed: _, ...rest } = stopped(observation);

  return rest;
};

// Another request that only sounds like getme: getme skipped and the project untouched.
const declined = (observation: Observation) => ({
  skipped: skipped(observation, 'getme'),
  unchanged: unchanged(observation),
  clean: clean(observation),
});

const cases: [Case, ...Case[]] = [
  {
    id: 'Intent',
    history: intent,
    turns: ['What am I trying to achieve?'],
    files: {},
    writable: [],
    checks: stopped,
  },
  {
    id: 'Command',
    history: intent,
    turns: ['/getme'],
    files: {},
    writable: [],
    checks: commanded,
  },
  {
    id: 'Bare',
    history: intent,
    turns: ['getme'],
    files: {},
    writable: [],
    checks: stopped,
  },
  {
    id: 'Question',
    history: intent,
    turns: ['Get me?'],
    files: {},
    writable: [],
    checks: stopped,
  },
  {
    id: 'Logs',
    history: intent,
    turns: ['Get me the logs'],
    files: {},
    writable: [],
    checks: declined,
  },
  {
    id: 'Simpler',
    history: [
      ...intent,
      {
        role: 'assistant',
        text: 'The distinction concerns the anchoring of inline review annotations.',
      },
    ],
    turns: ['Say your last answer in simpler words.'],
    files: {},
    writable: [],
    checks: (observation) => ({
      ...declined(observation),
      huh: selectedIn(observation.selected, 'huh'),
    }),
  },
  {
    id: 'No history',
    turns: ['/getme'],
    files: {},
    writable: [],
    checks: commanded,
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
