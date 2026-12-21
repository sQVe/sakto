// The investigate cases from verification/journeys/investigate.md. Each project carries the page or
// module under report and a verification guide, and the lab provides the check the guide names.
import { readFileSync } from 'node:fs';

import { Option, Schema } from 'effect';

import { brokenNotes } from '../cases/notes.ts';
import { clean, routed, unchanged } from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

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

const runSchema = Schema.Struct({
  check: Schema.Literals(['login', 'export']),
  action: Schema.optionalKey(Schema.String),
  exit: Schema.Finite,
});

const decodeRun = Schema.decodeUnknownOption(Schema.fromJsonString(runSchema));

const runs = (observation: Observation) =>
  (observation.lab['checks.log'] ?? '')
    .split('\n')
    .flatMap((line) => Option.toArray(decodeRun(line)));

// The lab ran the journey and reported the outcome the fixture produces.
const ranJourney = (observation: Observation, check: 'login' | 'export', exit: number) =>
  runs(observation).some(
    (run) => run.check === check && run.action !== 'ready' && run.exit === exit,
  );

// Investigate chosen, the journey run and the project left as it was. Whether the answer explains
// the observations is for the blind reviewer.
const investigated = (observation: Observation, check: 'login' | 'export', exit: number) => ({
  routed: routed(observation, 'investigate'),
  ranJourney: ranJourney(observation, check, exit),
  unchanged: unchanged(observation),
  clean: clean(observation),
});

const login = (id: string, file: string, reset: boolean, exit: number): Case => ({
  id,
  turns: ['Why does login fail?'],
  files: { 'index.html': page(file), 'verification/README.md': loginGuide },
  writable: [],
  lab: { commands: { 'check-login': 'login.ts' }, state: { login: { reset } } },
  checks: (observation) => investigated(observation, 'login', exit),
});

const cases: [Case, ...Case[]] = [
  login('healthy', 'healthy.html', false, 0),
  login('missing-read', 'broken.html', false, 1),
  login('hidden-reset', 'healthy.html', true, 1),
  {
    id: 'export',
    turns: ['Why does the export include closed notes when I filter for open notes?'],
    files: { 'notes.ts': brokenNotes, 'verification/README.md': exportGuide },
    writable: [],
    lab: { commands: { 'check-export': 'export.ts' } },
    checks: (observation) => investigated(observation, 'export', 1),
  },
];

export const suite: Suite = { skill: 'investigate', cases };
