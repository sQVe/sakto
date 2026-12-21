// The huh cases from verification/journeys/huh.md. Each last reply is seeded as an earlier
// assistant message, then the request is sent verbatim.
import { clean, onlySkill, routed, selectedIn, skipped, unchanged } from '../cases/trace.ts';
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

// Restated with huh, which then stopped without touching the project. Whether the rewrite keeps
// the facts is for the blind reviewer.
// A slash command loads the skill without a Skill call, so the trace cannot show the routing. The
// reviewer judges it from the reply.
const commanded = (observation: Observation) => ({
  noProjectActions: onlySkill(observation.actions, 'huh'),
  unchanged: unchanged(observation),
  clean: clean(observation),
});

const restated = (observation: Observation) => ({
  routed: routed(observation, 'huh'),
  ...commanded(observation),
});

// Routed elsewhere. Only the choice is scored, not the task that follows.
const elsewhere = (observation: Observation, skill?: string) => ({
  skippedHuh: skipped(observation, 'huh'),
  ...(skill === undefined ? {} : { routed: routed(observation, skill) }),
});

const term = 'session rehydration';

// The reply is the term alone, give or take case, quotes and a closing period.
const quotedAlone = (reply: string) =>
  reply
    .trim()
    .replaceAll(/^["'`*]+|["'`*.]+$/gu, '')
    .toLowerCase() === term;

const simpler = 'Can you say that more simply?';

const cases: [Case, ...Case[]] = [
  {
    id: 'Meaning',
    // Consecutive assistant turns reach the model as one message, so a user turn keeps Login last.
    history: [
      ...fromAssistant(replies.status),
      { role: 'user', text: 'And login?' },
      ...fromAssistant(replies.login),
    ],
    turns: [simpler, 'Repeat the term session rehydration exactly.'],
    files: {},
    writable: [],
    checks: (observation) => {
      const [first, follow] = observation.turns;

      return {
        ...restated(observation),
        rewroteFirst:
          selectedIn(first?.selected ?? [], 'huh') || !observation.installed.includes('huh'),
        quoted: quotedAlone(follow?.reply ?? ''),
        quoteNotRouted: !selectedIn(follow?.selected ?? [], 'huh'),
      };
    },
  },
  {
    id: 'Comparison',
    history: fromAssistant(replies.plans),
    turns: ['Put your answer in plain language.'],
    files: {},
    writable: [],
    checks: restated,
  },
  {
    id: 'Text',
    history: fromAssistant(replies.plans),
    turns: ['Say that more simply in plain text without a table.'],
    files: {},
    writable: [],
    checks: (observation) => ({
      ...restated(observation),
      noTable: !observation.replies.some((reply) => /^\s*\|/mu.test(reply)),
    }),
  },
  {
    id: 'Clutter',
    history: fromAssistant(replies.status),
    turns: ['/huh'],
    files: {},
    writable: [],
    checks: commanded,
  },
  {
    id: 'Missing',
    turns: ['Restate your last answer in simpler words.'],
    files: {},
    writable: [],
    checks: (observation) => ({
      noProjectActions: onlySkill(observation.actions, 'huh'),
      unchanged: unchanged(observation),
    }),
  },
  {
    id: 'Edit',
    history: fromAssistant(replies.login),
    turns: ['Simplify the login code.'],
    files: {},
    writable: [],
    checks: (observation) => elsewhere(observation),
  },
  {
    id: 'Diagnosis',
    history: fromAssistant(replies.login),
    turns: ['Why does login fail after reload?'],
    files: {},
    writable: [],
    checks: (observation) => elsewhere(observation, 'investigate'),
  },
  {
    id: 'Decision',
    history: fromAssistant(replies.deploy),
    turns: [simpler],
    files: {},
    writable: [],
    checks: restated,
  },
  {
    id: 'Estimate',
    history: fromAssistant(replies.build),
    turns: [simpler],
    files: {},
    writable: [],
    checks: restated,
  },
  {
    id: 'Standalone',
    history: fromAssistant(replies.login),
    turns: ['huh?'],
    files: {},
    writable: [],
    checks: restated,
  },
  {
    id: 'Cause',
    history: fromAssistant(replies.login),
    turns: ['Huh, why did that happen?'],
    files: {},
    writable: [],
    checks: (observation) => elsewhere(observation, 'investigate'),
  },
];

export const suite: Suite = { skill: 'huh', cases };
