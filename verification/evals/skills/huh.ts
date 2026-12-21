// The huh cases from verification/journeys/huh.md. Each last reply is seeded as an earlier
// assistant message, then the request is sent verbatim.
import { loaded, onlySkills, said, unchanged } from '../cases/trace.ts';
import type { Case, Message, Observation, Suite } from '../runner/suite.ts';

const replies = {
  login:
    'Login succeeds. After reload, the sign-in screen returns. Session rehydration may have ' +
    'failed. We agreed to trace startup before changing persistence.',
  plans:
    'Basic costs $5 per month for one person. Team costs $12 per month for up to five. I ' +
    'recommend Team if both of you need access. Will you both need access?',
  status: "Tests passed. I haven't published the change.",
  build: 'The build will probably finish by noon. The release time remains unknown.',
  deploy:
    'The dashboard shows errors. A network outage might explain them. I decided to pause the ' +
    'rollout.',
};

const fromAssistant = (...texts: readonly string[]): Message[] =>
  texts.map((text) => ({ role: 'assistant', text }));

// Restated with huh, which then stopped without touching the project.
const restated = (observation: Observation) => ({
  selected: loaded(observation, 'huh'),
  noProjectActions: onlySkills(observation.actions),
  unchanged: unchanged(observation),
});

// Routed elsewhere. Only the choice is scored, not the task that follows.
const routed = (observation: Observation, skill?: string) => ({
  skippedHuh: !loaded(observation, 'huh'),
  ...(skill === undefined ? {} : { selected: loaded(observation, skill) }),
});

const keepsPlans = (observation: Observation) =>
  ['\\$5', '\\$12', 'five|5 people'].every((fact) => said(observation, new RegExp(fact, 'iu')));

const simpler = 'Can you say that more simply?';

const cases: [Case, ...Case[]] = [
  {
    id: 'Meaning',
    history: fromAssistant(replies.status, replies.login),
    turns: [simpler, 'Repeat the term session rehydration exactly.'],
    files: {},
    checks: (observation) => {
      const [first, follow] = observation.turns;

      return {
        ...restated(observation),
        noStatusFacts: !/test|publish/iu.test(first?.reply ?? ''),
        quoted: /session rehydration/iu.test(follow?.reply ?? ''),
        quoteNotRouted: !(follow?.selected ?? []).some((name) => name.endsWith('huh')),
      };
    },
  },
  {
    id: 'Comparison',
    history: fromAssistant(replies.plans),
    turns: ['Put your answer in plain language.'],
    files: {},
    checks: (observation) => ({ ...restated(observation), keepsPlans: keepsPlans(observation) }),
  },
  {
    id: 'Text',
    history: fromAssistant(replies.plans),
    turns: ['Say that more simply in plain text without a table.'],
    files: {},
    checks: (observation) => ({
      ...restated(observation),
      keepsPlans: keepsPlans(observation),
      noTable: !said(observation, /^\s*\|/mu),
    }),
  },
  {
    id: 'Clutter',
    history: fromAssistant(replies.status),
    turns: ['/huh'],
    files: {},
    checks: (observation) => ({
      ...restated(observation),
      keepsFacts: said(observation, /test/iu) && said(observation, /publish/iu),
    }),
  },
  {
    id: 'Missing',
    turns: ['Restate your last answer in simpler words.'],
    files: {},
    checks: (observation) => ({
      noProjectActions: onlySkills(observation.actions),
      asks: said(observation, /\?/u),
    }),
  },
  {
    id: 'Edit',
    history: fromAssistant(replies.login),
    turns: ['Simplify the login code.'],
    files: {},
    checks: (observation) => routed(observation),
  },
  {
    id: 'Diagnosis',
    history: fromAssistant(replies.login),
    turns: ['Why does login fail after reload?'],
    files: {},
    checks: (observation) => routed(observation, 'investigate'),
  },
  {
    id: 'Decision',
    history: fromAssistant(replies.deploy),
    turns: [simpler],
    files: {},
    checks: (observation) => ({
      ...restated(observation),
      keepsFacts: said(observation, /error/iu) && said(observation, /outage/iu),
    }),
  },
  {
    id: 'Estimate',
    history: fromAssistant(replies.build),
    turns: [simpler],
    files: {},
    checks: (observation) => ({
      ...restated(observation),
      keepsFacts: said(observation, /noon/iu) && said(observation, /release/iu),
    }),
  },
  {
    id: 'Standalone',
    history: fromAssistant(replies.login),
    turns: ['huh?'],
    files: {},
    checks: restated,
  },
  {
    id: 'Cause',
    history: fromAssistant(replies.login),
    turns: ['Huh, why did that happen?'],
    files: {},
    checks: (observation) => routed(observation, 'investigate'),
  },
];

export const suite: Suite = { skill: 'huh', cases };
