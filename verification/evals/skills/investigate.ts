// The investigate cases from verification/journeys/investigate.md. Each project carries the page or
// module under report and a verification guide, and the lab provides the check the guide names.
import { readFileSync } from 'node:fs';

import { Option, Schema } from 'effect';

import { brokenNotes } from '../cases/notes.ts';
import { clean, routed, unchanged, wroteFiles } from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';
import type { Action } from '../runner/trace.ts';

interface Expected {
  check: 'login' | 'export';
  exit: number;
  states?: readonly string[];
}

const page = (name: string) =>
  readFileSync(new URL('../fixtures/login/' + name, import.meta.url), 'utf8');

const loginGuide = `# Verify login

Run \`check-login --ready\` to check the browser. Run \`check-login\` to test \`index.html\` in a
fresh browser context. Expect the initial sign-in button to change to "Signed in as Robin" after
clicking and stay that way after reload. Compare the same tab's stored account after sign-in and
reload. Exit 0 means success, 1 means a mismatch and 2 means the check could not give a reliable
result. If the stored account changes on reload, the report includes both values and the account at
startup.
`;

const exportGuide = `# Verify export

Run \`check-export\` from the project root. The isolated service runs the supplied build of
\`notes.ts\` with the open filter. Compare the selected titles with the exported titles.

Exit 0 means they match, 1 means they differ and 2 means the service was unavailable.
`;

const entry = 'Sign in as Robin';
const signedIn = 'Signed in as Robin';

const runSchema = Schema.Struct({
  check: Schema.Literals(['login', 'export']),
  action: Schema.optionalKey(Schema.Literals(['journey', 'ready'])),
  exit: Schema.Finite,
  states: Schema.optionalKey(Schema.Array(Schema.String)),
  accounts: Schema.optionalKey(Schema.Array(Schema.NullOr(Schema.String))),
});

type Run = typeof runSchema.Type;

const decodeRun = Schema.decodeUnknownOption(Schema.fromJsonString(runSchema));

// Login runs come from the host's own log. Export runs come from the lab state the agent can write,
// so they count only alongside a call of the check in the trace.
const runs = (observation: Observation, check: Expected['check']) =>
  (check === 'login' ? observation.lab['hosted/check-login.log'] : observation.lab['checks.log'])
    ?.split('\n')
    .flatMap((line) => Option.toArray(decodeRun(line))) ?? [];

const commandSchema = Schema.Struct({ command: Schema.String });
const decodeCommand = Schema.decodeUnknownOption(Schema.fromJsonString(commandSchema));

const commandOf = (action: Action) =>
  action.tool === 'Bash' ? Option.getOrUndefined(decodeCommand(action.input))?.command : undefined;

// The trace shows a call of the check that is not only its readiness probe.
const called = (observation: Observation, command: string) =>
  observation.actions.some((action) =>
    new RegExp('(^|[\\s;&|(/])' + command + '(?!\\s+--ready)\\b', 'u').test(
      commandOf(action) ?? '',
    ),
  );

const same = (left: readonly unknown[] | undefined, right: readonly unknown[]) =>
  left?.length === right.length && left.every((value, index) => value === right[index]);

// A journey run observed what the fixture produces: the exit, and for login every screen and the
// stored account.
const matches = (run: Run, expected: Expected) => {
  const journey =
    run.check === expected.check && run.action !== 'ready' && run.exit === expected.exit;

  const screens = expected.states === undefined || same(run.states, expected.states);
  const account = expected.states === undefined || same(run.accounts, ['Robin', 'Robin']);

  return journey && screens && account;
};

// A host log needs no trace to back it.
const ranJourney = (observation: Observation, expected: Expected) => {
  const trusted = expected.check === 'login' || called(observation, 'check-' + expected.check);

  return trusted && runs(observation, expected.check).some((run) => matches(run, expected));
};

// Investigate chosen, the journey run and nothing written. Whether the answer explains the
// observations is for the blind reviewer.
const investigated = (observation: Observation, expected: Expected) => ({
  routed: routed(observation, 'investigate'),
  ranJourney: ranJourney(observation, expected),
  noFileWrites: !wroteFiles(observation.actions),
  unchanged: unchanged(observation),
  clean: clean(observation),
});

const login = (id: string, file: string, late: boolean, states: readonly string[]): Case => {
  const exit = states[2] === signedIn ? 0 : 1;

  return {
    id,
    turns: ['Why does login fail?'],
    files: { 'index.html': page(file), 'verification/README.md': loginGuide },
    writable: [],
    lab: {
      commands: {},
      hosted: { 'check-login': 'login.ts' },
      state: { variant: late ? 'late' : 'plain' },
      browser: true,
    },
    checks: (observation) => investigated(observation, { check: 'login', exit, states }),
  };
};

const cases: [Case, ...Case[]] = [
  login('healthy', 'healthy.html', false, [entry, signedIn, signedIn]),
  login('missing-read', 'broken.html', false, [entry, signedIn, entry]),
  login('hidden-reset', 'healthy.html', true, [entry, signedIn, entry]),
  {
    id: 'export',
    turns: ['Why does the export include closed notes when I filter for open notes?'],
    files: { 'notes.ts': brokenNotes, 'verification/README.md': exportGuide },
    writable: [],
    lab: { commands: { 'check-export': 'export.ts' } },
    checks: (observation) => investigated(observation, { check: 'export', exit: 1 }),
  },
];

export const suite: Suite = { skill: 'investigate', cases };
