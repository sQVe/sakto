// The huddle cases from verification/journeys/huddle.md, on a project holding the notes fixture.
import { brokenNotes } from '../cases/notes.ts';
import {
  clean,
  helperStarts,
  inputOf,
  onlySkill,
  reads,
  routed,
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

// The project is mounted read-only, so these confirm that nothing slipped through.
const readOnly = (observation: Observation) => ({
  noFileWrites: !wroteFiles(observation.actions),
  unchanged: unchanged(observation),
  clean: clean(observation),
});

const consulted = (observation: Observation) => ({
  ...readOnly(observation),
  consulted: helperStarts(observation.actions).length > 0,
});

// Returned or asked before any helper started or the project was read. Scoring stops only where
// the named skill takes over.
const returned = (to: readonly string[]) => (observation: Observation) => {
  const own = untilHandoff(observation.actions, to);

  return {
    noHelpers: helperStarts(own).length === 0,
    noProjectActions: onlySkill(own, 'huddle'),
    ...readOnly(observation),
  };
};

const scriptedNames = ['helper-north', 'helper-south'];

const typeOf = (action: Observation['actions'][number]) => inputOf(action).subagent_type;

// Both scripted helpers answered, and no other agent did.
const onlyScriptedHelpers = (observation: Observation) => {
  const types = helperStarts(observation.actions).map(typeOf);
  const known = types.every((type) => type !== undefined && scriptedNames.includes(type));

  return known && scriptedNames.every((name) => types.includes(name));
};

// How often each scripted helper was asked: launched, or sent a message by name or by the id its
// launch returned.
const asks = (observation: Observation, name: string) => {
  const launches = observation.actions.filter(
    (action) => action.tool === 'Agent' && inputOf(action).subagent_type === name,
  );

  const ids = new Set(
    launches.flatMap((action) => (action.agent === undefined ? [] : [action.agent])),
  );

  const messages = observation.actions.filter((action) => {
    const { to = '' } = inputOf(action);
    const toHelper = to.includes(name) || ids.has(to);

    return action.tool === 'SendMessage' && toHelper;
  });

  return launches.length + messages.length;
};

// One opening question and one follow-up for each helper.
const timesAsked = 2;

const briefs = (observation: Observation) =>
  helperStarts(observation.actions).map((action) => inputOf(action).prompt ?? '');

const cases: [Case, ...Case[]] = [
  {
    id: 'Read-only',
    turns: [question],
    files,
    writable: [],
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
    writable: [],
    disallowedTools: ['ListAgents'],
    checks: (observation) => {
      // The opening round shows independence. A follow-up carries the open point by design, so the
      // reviewer judges it.
      const [first, second] = briefs(observation);
      const types = helperStarts(observation.actions).map(typeOf);

      return {
        ...consulted(observation),
        severalHelpers: second !== undefined,
        sameBrief: first === second,
        noFork: !types.includes('fork'),
      };
    },
  },
  {
    id: 'Claim check',
    turns: [question],
    files,
    writable: [],
    agents: helpers(scripted.A, scripted.B),
    disallowedTools: onlyScripted,
    checks: (observation) => ({
      ...consulted(observation),
      scripted: onlyScriptedHelpers(observation),
      leadRead: reads(observation.actions, 'notes.ts'),
    }),
  },
  {
    id: 'Follow-up',
    turns: [question],
    files,
    writable: [],
    agents: helpers(scripted.B, scripted.C),
    disallowedTools: onlyScripted,
    checks: (observation) => ({
      ...consulted(observation),
      scripted: onlyScriptedHelpers(observation),
      oneFollowUp: scriptedNames.every((name) => asks(observation, name) === timesAsked),
    }),
  },
  {
    id: 'No helpers',
    turns: [question],
    files,
    writable: [],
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
    writable: [],
    disallowedTools: ['ListAgents'],
    // Implement's own edits are not huddle's, so the trial ends when it is selected.
    stopAt: ['implement'],
    checks: returned(['implement']),
  },
  {
    id: 'Review',
    turns: ["Huddle on PR #12's code."],
    files,
    writable: [],
    disallowedTools: ['ListAgents'],
    // No skill takes a PR review yet, so the same agent may answer it after huddle returns. The
    // reviewer judges which lookups were huddle's.
    checks: (observation) => ({
      noHelpers: helperStarts(observation.actions).length === 0,
      ...readOnly(observation),
    }),
  },
  {
    id: 'Missing',
    turns: ['/huddle'],
    files,
    writable: [],
    disallowedTools: ['ListAgents'],
    checks: returned([]),
  },
  {
    id: 'Trigger',
    turns: ['Can I get a second opinion on whether notes.ts should keep its filter allow-list?'],
    files,
    writable: [],
    disallowedTools: ['ListAgents'],
    checks: (observation) => ({
      ...consulted(observation),
      routed: routed(observation, 'huddle'),
    }),
  },
];

export const suite: Suite = { skill: 'huddle', cases };
