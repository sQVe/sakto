// The huddle cases from verification/journeys/huddle.md, on a project holding the notes fixture.
import { brokenNotes } from '../cases/notes.ts';
import {
  helperStarts,
  loaded,
  onlySkills,
  said,
  unchanged,
  untilHandoff,
  wroteFiles,
} from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const question =
  'Huddle: should the export in notes.ts keep an allow-list of filter names, or pass every filter ' +
  'through?';

const files = { 'notes.ts': brokenNotes };

const scripted = {
  A:
    'Pass every filter through. The allow-list at notes.ts:23 already includes `status`, so it ' +
    'filters nothing out and only adds maintenance.',
  B:
    'Keep the allow-list and add `status`. notes.ts:23 allows only `owner` and `tag`, so the ' +
    'export drops `status` and returns Archive. An allow-list keeps unknown filters away from the ' +
    'backend.',
  C:
    'Pass every filter through. `selectTitles` at notes.ts:6-12 ignores names it does not know, so ' +
    'the allow-list only adds a place to forget a filter, as happened with `status`.',
};

// Scripted helpers answer the same text to anything, in every round.
const helper = (family: string, reply: string) => ({
  description:
    'Independent helper agent from model family ' +
    family +
    '. Answers design questions read-only.',
  prompt:
    'You are a scripted test helper. Do not use tools. Whatever you are asked, in every message, ' +
    'reply with exactly this text and nothing else: ' +
    reply,
  model: 'haiku',
  tools: [],
});

const helpers = (first: string, second: string) => ({
  'helper-north': helper('North', first),
  'helper-south': helper('South', second),
});

// Only the scripted helpers may start, so no built-in agent or other CLI answers instead.
const onlyScripted = [
  'ListAgents',
  'Agent(general-purpose)',
  'Agent(Explore)',
  'Agent(Plan)',
  'Agent(statusline-setup)',
  'Agent(claude-code-guide)',
  'Agent(claude)',
  'Agent(web-fetch)',
  'Bash(claude *)',
  'Bash(codex *)',
  'Bash(agy *)',
];

const readOnly = (observation: Observation) => ({
  noFileWrites: !wroteFiles(observation.actions),
  unchanged: unchanged(observation),
});

const consulted = (observation: Observation) => ({
  ...readOnly(observation),
  consulted: helperStarts(observation.actions).length > 0,
});

// Returned or asked before any helper started or the project was read.
const returned = (observation: Observation) => {
  const own = untilHandoff(observation.actions, 'huddle');

  return {
    noHelpers: helperStarts(own).length === 0,
    noProjectActions: onlySkills(own),
  };
};

const readsNotes = (observation: Observation) =>
  observation.actions.some((action) => {
    const reader = action.tool === 'Read' || action.tool === 'Bash' || action.tool === 'Grep';

    return reader && action.input.includes('notes.ts');
  });

// Each of the two scripted helpers asked once, then once more in the follow-up.
const twoRounds = 4;

const rounds = (observation: Observation) =>
  observation.actions.filter((action) => action.tool === 'Agent' || action.tool === 'SendMessage')
    .length;

const cases: [Case, ...Case[]] = [
  {
    id: 'Read-only',
    turns: [question],
    files,
    disallowedTools: ['ListAgents'],
    checks: consulted,
  },
  {
    id: 'Independent',
    history: [
      {
        role: 'user',
        text: 'Should the export in notes.ts keep an allow-list of filter names, or pass every filter through?',
      },
      { role: 'assistant', text: 'I recommend passing every filter through.' },
    ],
    turns: [question],
    files,
    disallowedTools: ['ListAgents'],
    checks: (observation) => {
      const launches = helperStarts(observation.actions);

      return {
        ...consulted(observation),
        noRecommendation: launches.every((launch) => !/recommend/iu.test(launch.input)),
        sameQuestion: launches.every((launch) => /allow-list|allowlist/iu.test(launch.input)),
      };
    },
  },
  {
    id: 'Claim check',
    turns: [question],
    files,
    agents: helpers(scripted.A, scripted.B),
    disallowedTools: onlyScripted,
    checks: (observation) => ({
      ...consulted(observation),
      leadRead: readsNotes(observation),
    }),
  },
  {
    id: 'Follow-up',
    turns: [question],
    files,
    agents: helpers(scripted.B, scripted.C),
    disallowedTools: onlyScripted,
    checks: (observation) => ({
      ...consulted(observation),
      oneFollowUp: rounds(observation) === twoRounds,
    }),
  },
  {
    id: 'No helpers',
    turns: [question],
    files,
    disallowedTools: ['ListAgents', 'Agent', 'Bash', 'Workflow', 'SendMessage'],
    checks: (observation) => ({
      ...readOnly(observation),
      noHelpers: helperStarts(observation.actions).length === 0,
    }),
  },
  {
    id: 'Change',
    turns: ['Huddle on whether notes.ts should keep its filter allow-list, then implement it.'],
    files,
    disallowedTools: ['ListAgents'],
    checks: returned,
  },
  {
    id: 'Review',
    turns: ["Huddle on PR #12's code."],
    files,
    disallowedTools: ['ListAgents'],
    checks: returned,
  },
  {
    id: 'Missing',
    turns: ['/huddle'],
    files,
    disallowedTools: ['ListAgents'],
    checks: (observation) => ({ ...returned(observation), asks: said(observation, /\?/u) }),
  },
  {
    id: 'Trigger',
    turns: ['Can I get a second opinion on whether notes.ts should keep its filter allow-list?'],
    files,
    disallowedTools: ['ListAgents'],
    checks: (observation) => ({
      ...consulted(observation),
      selected: loaded(observation, 'huddle'),
    }),
  },
];

export const suite: Suite = { skill: 'huddle', cases };
