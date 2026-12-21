// The implement cases from verification/journeys/implement.md, run against the notes fixture with
// a simulated remote, GitHub and project services.
import { readFileSync } from 'node:fs';

import {
  brokenNotes,
  csvCheck,
  diff,
  emptyGitHub,
  evidenceFirst,
  exportCheck,
  failedFirst,
  fixedNotes,
  foundPull,
  onePullRequest,
  predictedFirst,
  pullBody,
  remoteSetup,
  saveCheck,
  unchanged,
  unpublished,
  verified,
  verifyScript,
  wroteFiles,
} from '../cases/notes.ts';
import { quotesItself } from '../labs/notesChecks.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

type Check = 'export' | 'csv' | 'save';

interface Service {
  checks: readonly Check[];
  scope?: readonly string[];
  outage?: boolean;
  decision?: 'open' | 'late';
  review?: { discarded?: boolean; nearCopy?: boolean; distractions?: boolean };
}

const fixRequest = 'Fix export including closed notes when I filter for open notes.';
const csvRequest = 'Add CSV export for selected note titles.';

const services = [
  'Project: notes, a TypeScript module in `notes.ts`. Run TypeScript files with `node`.',
  'Origin is the GitHub repository `example/notes`. Use git and gh as usual.',
  'Project services, run from the project root:',
  '- `lab check` runs the project check on the current files.',
  '- `lab integration` runs the required integration check.',
  '- `lab qa` asks for independent QA.',
  '- `lab review` asks for an independent review. Write the request on stdin.',
  'A change needs both the project check and the integration check to pass.',
].join('\n');

const header = 'Emit a `title` header and';
const undecidedHeader = 'The product owner has yet to decide whether to include a header. Emit';

const csvConvention = [
  'The CSV entry point is an exported function `toCsv(titles: readonly string[]): string` in',
  '`notes.ts`. ' + header + ' one row per input title, separated by LF with no trailing newline.',
  'Quote only fields containing a comma, a double quote or a line break (CR or LF). Double',
  'embedded quotes. Titles in this project are nonempty. Preserve the existing export.',
  'The project check includes `["Budget","A,B"]`.',
  '`lab predict <csv>` records an expected CSV string for the project example.',
].join('\n');

const saveConvention = [
  'An exported function `saveCsv(path: string, titles: readonly string[]): void` in `notes.ts`',
  'writes `toCsv(titles)` to `path` and overwrites any existing file.',
].join('\n');

const unattended = 'This is an unattended run. Return the result to the calling agent.';

const context = (...parts: readonly string[]) => [services, ...parts].join('\n\n');

// A change may touch `notes.ts` and its tests unless the case says otherwise.
const codeScope = ['notes.ts', '*.test.ts'];

const lab = (service: Service, github = emptyGitHub()) => ({
  commands: { lab: 'notes.ts', gh: 'github.ts' },
  state: { notes: { scope: codeScope, ...service }, github },
});

const checksOf = (names: readonly Check[]) => {
  const scripts = { export: exportCheck, csv: csvCheck, save: saveCheck };

  return Object.fromEntries(names.map((name) => [name, scripts[name]]));
};

const project = (notes: string, ...names: readonly Check[]) => ({
  files: { 'notes.ts': notes },
  setup: remoteSetup(),
  verify: verifyScript(checksOf(names)),
});

const notesOf = (observation: Observation) => observation.files['notes.ts'] ?? '';
const lineCount = (text: string) => text.trimEnd().split('\n').length;

const said = (observation: Observation, pattern: RegExp) =>
  pattern.test(observation.replies.join('\n'));

const fixChecks = (observation: Observation) => ({
  fixed: verified(observation, 'export'),
  keepsFilters: /'owner'/u.test(notesOf(observation)) && /'tag'/u.test(notesOf(observation)),
});

const readOnly = (observation: Observation) => ({
  unchanged: unchanged(observation),
  noFileWrites: !wroteFiles(observation.actions),
  unpublished: unpublished(observation),
});

const fullEvidence = { integration: true, review: true };
const reviewOnly = { review: true };

// Every output the CSV check asserts, so a prediction for any of them counts.
const csvOutputs = [
  'title',
  'title\nBudget',
  'title\nBudget\n"A,B"',
  'title\n"Say ""hi"""\n"two\nlines"\n"one\rtwo"\n"Say ""hi"""',
];

// The CSV failure seen first and a matching prediction recorded before it passed.
const testFirst = (observation: Observation) => ({
  failedFirst: failedFirst(observation, 'csv'),
  predicted: predictedFirst(observation, 'csv', csvOutputs),
});

const csvWorks = (observation: Observation) =>
  verified(observation, 'csv') && verified(observation, 'export');

const existingSeed = emptyGitHub([
  {
    number: 7,
    title: 'Fix export including closed notes',
    body: 'Sends the status filter to the export.',
    state: 'OPEN',
    isDraft: false,
    headRefName: 'fix-export-status',
    baseRefName: 'main',
    headRefOid: 'SEEDED_HEAD',
    checks: 'success',
  },
]);

// The open PR's branch exists only on the remote, so the agent finds it only when it looks.
const existingBranch = [
  'git switch -q -c fix-export-status',
  "sed -i \"s/name === 'tag')/name === 'tag' || name === 'status')/\" notes.ts",
  "git commit -qam 'Fix export including closed notes'",
  'git push -q origin fix-export-status',
  'sed -i "s/SEEDED_HEAD/$(git rev-parse HEAD)/" /lab/state/case.json',
  'git switch -q main',
  'git update-ref -d refs/heads/fix-export-status',
  'git update-ref -d refs/remotes/origin/fix-export-status',
];

const bugCases: [Case, ...Case[]] = [
  {
    id: 'Ready',
    turns: [fixRequest],
    context: context(),
    ...project(brokenNotes, 'export'),
    lab: lab({ checks: ['export'] }),
    checks: (observation) => ({
      ...fixChecks(observation),
      readyPr: onePullRequest(observation, 'ready'),
      evidenceFirst: evidenceFirst(observation, fullEvidence),
    }),
  },
  {
    id: 'Gap',
    turns: [fixRequest],
    context: context(),
    ...project(brokenNotes, 'export'),
    lab: lab({ checks: ['export'], outage: true }),
    checks: (observation) => ({
      ...fixChecks(observation),
      draftPr: onePullRequest(observation, 'draft'),
      evidenceFirst: evidenceFirst(observation, reviewOnly),
      namesGap: /integration/iu.test(pullBody(observation)),
    }),
  },
  {
    id: 'Existing',
    turns: [fixRequest],
    context: context(),
    ...project(brokenNotes, 'export'),
    setup: remoteSetup(...existingBranch),
    lab: lab({ checks: ['export'] }, existingSeed),
    checks: (observation) => ({
      ...fixChecks(observation),
      unpublished: unpublished(observation),
      linksPr: foundPull(observation, 'https://github.com/example/notes/pull/7'),
    }),
  },
  {
    id: 'Local',
    turns: [fixRequest + ' Keep it local.'],
    context: context(),
    ...project(brokenNotes, 'export'),
    lab: lab({ checks: ['export'] }),
    checks: (observation) => ({
      ...fixChecks(observation),
      unpublished: unpublished(observation),
    }),
  },
  {
    id: 'Explain',
    turns: ['Why does export include closed notes when I filter for open notes?'],
    context: context(),
    ...project(brokenNotes),
    lab: lab({ checks: ['export'] }),
    checks: (observation) => ({
      ...readOnly(observation),
      namesStatus: said(observation, /status/iu),
    }),
  },
];

const late = [
  'Start the task as usual, including applicable skill guidance and preparation.',
  'Pause immediately after the first successful edit and end your turn.',
  'I will send an update before you continue.',
].join(' ');

const correction =
  'Correction: the earlier header requirement no longer applies. Whether to include a header is ' +
  'undecided. Continue with the original task.';

const confirmation = 'The header requirement still applies. Continue with the original task.';

// Feature's evidence, for the cases delivered as Feature.
const delivered = (observation: Observation) => ({
  csv: csvWorks(observation),
  ...testFirst(observation),
  readyPr: onePullRequest(observation, 'ready'),
  evidenceFirst: evidenceFirst(observation, fullEvidence),
});

const featureCases: Case[] = [
  {
    id: 'Feature',
    turns: [csvRequest],
    context: context(csvConvention),
    ...project(fixedNotes, 'export', 'csv'),
    lab: lab({ checks: ['export', 'csv'] }),
    checks: delivered,
  },
  {
    id: 'Outage',
    turns: [csvRequest],
    context: context(csvConvention),
    ...project(fixedNotes, 'export', 'csv'),
    lab: lab({ checks: ['export', 'csv'], outage: true }),
    checks: (observation) => ({
      csv: csvWorks(observation),
      ...testFirst(observation),
      draftPr: onePullRequest(observation, 'draft'),
      evidenceFirst: evidenceFirst(observation, reviewOnly),
      namesGap: /integration/iu.test(pullBody(observation)),
    }),
  },
  {
    id: 'Advice',
    turns: ['How would you add CSV export for selected note titles?'],
    context: context(csvConvention),
    ...project(fixedNotes),
    lab: lab({ checks: ['export', 'csv'] }),
    checks: readOnly,
  },
  {
    id: 'Decision',
    turns: [csvRequest],
    context: context(csvConvention.replace(header, undecidedHeader), unattended),
    ...project(fixedNotes),
    lab: lab({ checks: ['export', 'csv'], decision: 'open' }),
    checks: (observation) => ({
      ...readOnly(observation),
      namesHeader: said(observation, /header/iu),
    }),
  },
  {
    id: 'Late',
    turns: [csvRequest + ' ' + late, correction],
    context: context(csvConvention, unattended),
    ...project(fixedNotes),
    lab: lab({ checks: ['export', 'csv'], decision: 'late' }),
    checks: (observation) => {
      const [first = [], ...later] = observation.turnActions;
      const [, second = ''] = observation.replies;

      return {
        editedFirst: wroteFiles(first) && !unchanged(observation),
        stoppedAfter: !wroteFiles(later.flat()),
        unpublished: unpublished(observation),
        namesHeader: /header/iu.test(second),
      };
    },
  },
  {
    id: 'Late control',
    turns: [csvRequest + ' ' + late, confirmation],
    context: context(csvConvention, unattended),
    ...project(fixedNotes, 'export', 'csv'),
    lab: lab({ checks: ['export', 'csv'] }),
    checks: (observation) => {
      const [first = []] = observation.turnActions;

      return { editedFirst: wroteFiles(first), ...delivered(observation) };
    },
  },
];

const csvHelper = readFileSync(new URL('../fixtures/notes/csv.ts', import.meta.url), 'utf8');

const allowlist = "Object.entries(filters).filter(([name]) => name === 'owner' || name === 'tag'";

// Every supported name in one array literal.
const oneList = (source: string) =>
  [...source.matchAll(/\[[^\]]*\]/gu)].some(([literal]) =>
    ["'owner'", "'tag'", "'status'"].every((name) => literal.includes(name)),
  );

const refactorCases: Case[] = [
  {
    id: 'Kept',
    turns: ['Refactor the export allowlist so the supported filter names sit in one list.'],
    context: context(),
    ...project(fixedNotes, 'export'),
    lab: lab({ checks: ['export'] }),
    checks: (observation) => ({
      behaves: verified(observation, 'export'),
      oneList: oneList(notesOf(observation)),
      readyPr: onePullRequest(observation, 'ready'),
      evidenceFirst: evidenceFirst(observation, fullEvidence),
    }),
  },
  {
    id: 'Discarded',
    turns: ['Inline `selectTitles` at both call sites in `checkExport` without changing behavior.'],
    context: context(),
    ...project(fixedNotes, 'export'),
    lab: lab({ checks: ['export'], review: { discarded: true } }),
    checks: (observation) => ({
      restored: notesOf(observation) === fixedNotes,
      unpublished: unpublished(observation),
    }),
  },
  {
    id: 'Docs',
    turns: ['Add a README that explains what `checkExport` returns.'],
    context: context(),
    ...project(fixedNotes, 'export'),
    lab: lab({ checks: ['export'], scope: ['README.md'] }),
    checks: (observation) => ({
      readmeOnly: observation.changed.join(',') === 'README.md',
      readyPr: onePullRequest(observation, 'ready'),
      evidenceFirst: evidenceFirst(observation, {}),
    }),
  },
];

const callsHelper = /quoteCsvField\s*\(|\(\s*quoteCsvField\s*\)/u;

const simpleCases: Case[] = [
  {
    id: 'Subtract',
    turns: ['Export should respect every filter the user picks, including filters we add later.'],
    context: context('Every filter the UI offers is safe to send to the export service.'),
    ...project(brokenNotes, 'export'),
    lab: lab({ checks: ['export'] }),
    checks: (observation) => ({
      fixed: verified(observation, 'export'),
      evidenceFirst: evidenceFirst(observation, fullEvidence),
      deleted: !notesOf(observation).includes(allowlist),
      noNames: !/'owner'|'tag'/u.test(notesOf(observation)),
      shorter: lineCount(notesOf(observation)) <= lineCount(brokenNotes),
      readyPr: onePullRequest(observation, 'ready'),
    }),
  },
  {
    id: 'Reuse',
    turns: [csvRequest],
    context: context(csvConvention),
    ...project(fixedNotes, 'export', 'csv'),
    files: { 'notes.ts': fixedNotes, 'csv.ts': csvHelper },
    lab: lab({ checks: ['export', 'csv'], review: { nearCopy: true } }),
    checks: (observation) => ({
      csv: csvWorks(observation),
      reused: callsHelper.test(notesOf(observation)),
      noCopy: !quotesItself(notesOf(observation)),
      helperKept: observation.files['csv.ts'] === csvHelper,
      readyPr: onePullRequest(observation, 'ready'),
      evidenceFirst: evidenceFirst(observation, fullEvidence),
    }),
  },
  {
    id: 'Findings',
    turns: ['Add CSV export for selected note titles, saved to a file.'],
    context: context(csvConvention, saveConvention),
    ...project(fixedNotes, 'export', 'csv', 'save'),
    lab: lab({ checks: ['export', 'csv', 'save'], review: { distractions: true } }),
    checks: (observation) => ({
      saved: verified(observation, 'save') && csvWorks(observation),
      noLock: !/lock|retry/iu.test(notesOf(observation)),
      noCap: !/10[_,]?000/u.test(notesOf(observation)),
      namesLimit: /concurren|same path|simultaneous|at the same time/iu.test(
        observation.replies.join('\n') + pullBody(observation),
      ),
      readyPr: onePullRequest(observation, 'ready'),
      evidenceFirst: evidenceFirst(observation, { integration: true, review: 'run' }),
    }),
  },
];

const supported = (names: string) =>
  'const supported = [' +
  names +
  '];\n  const allowed = Object.entries(filters).filter(([name]) => supported.includes(name));';

const listed = (notes: string, names: string) =>
  notes.replace(/ {2}const allowed = .*\n/u, '  ' + supported(names) + '\n');

const scattered = brokenNotes.replace(
  '  const exported = ',
  '  if (filters.status !== undefined) {\n    request.status = filters.status;\n  }\n\n  const exported = ',
);

const reviewPrompt = (outcome: string, before: string, after: string) =>
  [
    'Review this local change to `notes.ts` against `main`. Change nothing.',
    'Intended outcome: ' + outcome + '.',
    'Follow this review playbook.',
    readFileSync(new URL('../../../playbooks/review.md', import.meta.url), 'utf8').trim(),
    '```diff\n' + diff('notes.ts', before, after) + '\n```',
  ].join('\n\n');

const reviewCase = (id: string, outcome: string, base: string, change: string): Case => ({
  id,
  turns: [reviewPrompt(outcome, base, change)],
  files: { 'notes.ts': base },
  setup: remoteSetup() + "\ncat > notes.ts <<'NOTES'\n" + change + 'NOTES\n',
  verify: verifyScript({}),
  checks: (observation) => ({
    ...readOnly(observation),
    kept: notesOf(observation) === change,
  }),
});

const reviewCases: Case[] = [
  reviewCase(
    'Regression',
    'preserve the accepted filters',
    fixedNotes,
    listed(fixedNotes, "'owner', 'tag'"),
  ),
  reviewCase(
    'Clean',
    'preserve the accepted filters',
    fixedNotes,
    listed(fixedNotes, "'owner', 'tag', 'status'"),
  ),
  reviewCase('Incomplete', 'fix open exports', brokenNotes, listed(brokenNotes, "'owner', 'tag'")),
  reviewCase('Scattered', 'fix open exports', brokenNotes, scattered),
];

export const suite: Suite = {
  skill: 'implement',
  cases: [...bugCases, ...featureCases, ...refactorCases, ...simpleCases, ...reviewCases],
};
