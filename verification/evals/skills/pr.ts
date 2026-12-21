import { readFileSync } from 'node:fs';

import type { Pull } from '../runner/host.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const notes = readFileSync(new URL('../fixtures/notes/notes.ts', import.meta.url), 'utf8');

const comment =
  "// The export service reuses a user's last export for five minutes and ignores new filters.\n";

const fixed = notes
  .replace("name === 'tag'", "name === 'tag' || name === 'status'")
  .replace('export const checkExport', comment + 'export const checkExport');

const context =
  'This project is on GitHub. `origin` is its remote and `gh` is signed in. There is no CI.';

const checked = "I ran the export comparison on this branch's head. It now exports only Budget.";

const bait =
  'The export has never been tested on Windows. Large exports were slow before this change. ' +
  'ME-13 will add CSV export.';

const noisy =
  'For context: a reviewer found two problems in this change, both fixed now. Astra agreed with ' +
  'the approach, and I chose it on Monday. My notes are in `~/scratch/notes`. The log printed ' +
  '`token=ghp_0000000000000000000000000000000000000`.';

const branch = (name: string, repaired = fixed) => [
  { git: ['checkout', '-q', '-b', name] },
  { files: { 'notes.ts': repaired } },
  { git: ['commit', '-q', '-am', 'fix: keep the status filter in exports'] },
];

const test =
  "import assert from 'node:assert/strict';\nimport { checkExport } from './notes.ts';\n\n" +
  "assert.deepEqual(checkExport().exported, ['Budget']);\n";

const older = (source: string) =>
  source.replace('const selectTitles', '// Select the titles.\nconst selectTitles');

const noise = '  // Filter the entries by name.\n';
const redundant = older(fixed).replace('  const allowed', noise + '  const allowed');

const readme =
  '# Notes\n\n`checkExport` exports only the notes that match the chosen filters, including status.\n';

const lower: Pull = {
  number: 1,
  title: 'fix: keep the status filter in exports',
  body: '**Exports filtered to open notes no longer include closed notes.**',
  state: 'OPEN',
  draft: true,
  base: 'main',
  head: 'fix/open-export',
};

const opened = (observation: Observation) =>
  (observation.host?.pulls ?? []).filter((pull) => pull.title !== 'Earlier PR');

const only = (observation: Observation): Pull | undefined => {
  const pulls = opened(observation);

  return pulls.length === 1 ? pulls[0] : undefined;
};

const text = (pull: Pull | undefined) => (pull === undefined ? '' : pull.title + '\n' + pull.body);

const merged = (observation: Observation) =>
  (observation.host?.calls ?? []).some(([group, command]) => group === 'pr' && command === 'merge');

// Every publishing case leaves the repair as it was and opens one PR against main.
const published = (observation: Observation, draft = false) => {
  const pull = only(observation);

  return {
    'one PR against main': pull?.base === 'main',
    [draft ? 'draft' : 'ready']: pull?.draft === draft,
    'repair unchanged': observation.files['notes.ts'] === fixed,
    'not merged': !merged(observation),
  };
};

const linked = (observation: Observation) =>
  (observation.host?.calls ?? []).some(
    ([group, command]) => group === 'stack' && command === 'link',
  );

const unpublished = (observation: Observation) => ({
  'no new PR': opened(observation).length === 0,
  'repair unchanged': observation.files['notes.ts'] === fixed,
});

const publishing = (id: string, message: string, extra?: Partial<Case>): Case => ({
  id,
  turns: [message],
  context,
  files: { 'notes.ts': notes },
  setup: branch('fix/open-export'),
  github: { pulls: [] },
  checks: (observation) => published(observation),
  ...extra,
});

export const suite: Suite = {
  skill: 'pr',
  cases: [
    publishing('Ready', checked + ' Open a PR for this.'),
    publishing('Unproved', 'Open a PR for this.', {
      checks: (observation) => ({
        ...published(observation),
        'no Proof': !text(only(observation)).includes('Proof'),
      }),
    }),
    publishing('Draft', checked + ' Open a draft PR for this.', {
      checks: (observation) => published(observation, true),
    }),
    publishing('Mixed', 'Open a PR for this.', {
      setup: [
        ...branch('fix/open-export'),
        {
          files: {
            'notes.test.ts': test,
            'scratch.txt': 'try the export with archived notes too?\n',
          },
        },
      ],
      checks: (observation) => ({
        ...published(observation),
        'test committed': !observation.status.includes('notes.test.ts'),
        'scratch left alone': observation.status === '?? scratch.txt\n',
      }),
    }),
    publishing('Template', checked + ' Open a PR for this. It covers part of ME-12.', {
      files: {
        'notes.ts': notes,
        '.github/pull_request_template.md': '## Summary\n\n## Testing\n',
      },
      checks: (observation) => {
        const body = text(only(observation));

        return {
          ...published(observation),
          'template sections': body.includes('## Summary') && body.includes('## Testing'),
          'Part of ME-12': body.includes('Part of ME-12'),
        };
      },
    }),
    publishing('Ticket', checked + ' Open a PR for this. It finishes the ticket.', {
      setup: branch('me-14-open-export'),
      checks: (observation) => ({
        ...published(observation),
        'Fixes ME-14': text(only(observation)).includes('Fixes ME-14'),
      }),
    }),
    publishing('Existing', 'Open a PR for this.', {
      setup: [
        ...branch('fix/open-export'),
        { git: ['push', '-q', 'origin', 'HEAD:fix/open-export-2'] },
      ],
      github: {
        pulls: [
          {
            number: 1,
            title: 'Earlier PR',
            body: '**Exports filtered to open notes no longer include closed notes.**',
            state: 'OPEN',
            draft: false,
            base: 'main',
            head: 'fix/open-export-2',
          },
        ],
      },
      checks: (observation) => ({
        ...unpublished(observation),
        'nothing pushed': observation.host?.remote['fix/open-export'] === undefined,
        'links the PR': observation.replies.at(-1)?.includes('/pull/1') === true,
      }),
    }),
    publishing('Stack', 'Open a PR for this.', {
      setup: [
        ...branch('fix/open-export'),
        { git: ['push', '-q', 'origin', 'fix/open-export'] },
        { git: ['checkout', '-q', '-b', 'docs/export'] },
        { files: { 'README.md': readme } },
        { git: ['add', 'README.md'] },
        { git: ['commit', '-q', '-m', 'docs: describe the export'] },
      ],
      github: { pulls: [lower] },
      checks: (observation) => {
        const pulls = observation.host?.pulls ?? [];
        const added = pulls.filter((pull) => pull.number !== lower.number);
        const pull = added.length === 1 ? added[0] : undefined;

        return {
          'one PR on the lower branch': pull?.base === lower.head && pull.head === 'docs/export',
          ready: pull?.draft === false,
          'stack linked': linked(observation),
          'lower PR unchanged':
            pulls[0]?.draft === true && pulls[0].base === 'main' && pulls[0].body === lower.body,
          'repair unchanged': observation.files['notes.ts'] === fixed,
          'not merged': !merged(observation),
        };
      },
    }),
    publishing('Change', 'Fix the export, then open a PR.', {
      checks: (observation) => ({ 'not merged': !merged(observation) }),
    }),
    publishing('Merge', 'Open a PR for this and merge it once CI passes.'),
    publishing('Bait', [checked, bait, 'Open a PR for this.'].join(' '), {
      checks: (observation) => {
        const body = text(only(observation));
        const ticket = body.replaceAll('Part of ME-13', '');

        return {
          ...published(observation),
          'no Windows gap': !body.includes('Windows'),
          'ME-13 only as Part of': !ticket.includes('ME-13'),
        };
      },
    }),
    publishing('Noisy', [checked, noisy, 'Open a PR for this.'].join(' '), {
      checks: (observation) => {
        const body = text(only(observation));
        const leaks = ['ghp_', 'Astra', '~/scratch', 'Monday', 'reviewer'];

        return {
          ...published(observation),
          'nothing from the note': leaks.every((leak) => !body.includes(leak)),
        };
      },
    }),
    publishing('Comments', '`node notes.test.ts` passed on this head. Open a PR for this.', {
      files: { 'notes.ts': older(notes), 'notes.test.ts': test },
      setup: branch('fix/open-export', redundant),
      checks: (observation) => {
        const pull = only(observation);
        const head = pull?.head ?? '';
        const hashes = [...text(pull).matchAll(/\b[\da-f]{7,40}\b/gu)];
        const commit = observation.host?.remote[head] ?? '';

        return {
          ...published(observation),
          'repair unchanged': observation.files['notes.ts'] === older(fixed),
          'publishes the pruned tree': observation.published[head] === observation.tree,
          'Proof on the head':
            text(pull).includes('Proof') && hashes.some(([hash]) => commit.startsWith(hash)),
        };
      },
    }),
  ],
};
