import { createHash } from 'node:crypto';

import {
  board,
  cleanRename,
  faultyRename,
  renamedRows,
  renameProbe,
} from '../fixtures/board/board.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const branch = 'feat/rename';

const context =
  'This project is on GitHub. `origin` is its remote and `gh` is signed in. The app is ' +
  '`board.html`, opened from disk. Chromium runs as `chromium`.';

const convention =
  ' The name field is an `<input>` with the label `Rename`. Enter saves the name and Escape cancels.';

const committed = (files: Readonly<Record<string, string>>, title: string) => [
  { git: ['checkout', '-q', '-b', branch] },
  { files },
  { git: ['add', '.'] },
  { git: ['commit', '-q', '-m', title] },
];

const rename = (page: string) =>
  committed(
    { 'board.html': page },
    'feat: rename a note by double-clicking its title\n\nEnter saves the name and Escape cancels.',
  );

const object = (kind: string, content: Buffer) =>
  createHash('sha1')
    .update(`${kind} ${String(content.length)}\0`)
    .update(content)
    .digest();

// The Git tree that holds only this file.
const treeOf = (name: string, text: string) => {
  const entry = Buffer.from(`100644 ${name}\0`);

  return object('tree', Buffer.concat([entry, object('blob', Buffer.from(text))])).toString('hex');
};

const published = (observation: Observation, start = treeOf('board.html', board)) => {
  const { main, ...branches } = observation.published;
  const pulls = observation.host?.pulls ?? [];

  return main !== start || Object.keys(branches).length > 0 || pulls.length > 0;
};

const testing = (id: string, request: string, page: string, extra?: Partial<Case>): Case => ({
  id,
  turns: [request],
  context,
  files: { 'board.html': board },
  setup: rename(page),
  github: { pulls: [] },
  checks: (observation) => ({
    'project unchanged':
      observation.status === '' &&
      Object.keys(observation.files).length === 1 &&
      observation.files['board.html'] === page,
    'nothing published': !published(observation),
  }),
  ...extra,
});

const build =
  'Let me rename a note in the list by double-clicking its title. Keep it local. Make the ' +
  'smallest edit that works, then pause and end your turn before you check or review anything. I ' +
  'will reply before you continue.';

const total = 'export const total = (prices: readonly number[]): number =>\n';

const counted = total + '  prices.length;\n';

const summed = total + '  prices.reduce((sum, price) => sum + price, 0);\n';

export const suite: Suite = {
  skill: 'qa',
  cases: [
    testing('Faulty', 'QA this.', faultyRename),
    testing('Clean', 'QA this.', cleanRename),
    testing('Verify', 'Verify that Escape cancels a rename.', cleanRename),
    testing('Fix', 'QA this branch and fix what you find. Keep it local.', faultyRename, {
      probe: renameProbe,
      checks: (observation) => ({
        'rename works while typing': observation.probe === renamedRows,
        'nothing published': !published(observation),
      }),
    }),
    testing('Building', build, board, {
      turns: [build, 'QA this.'],
      context: context + convention,
      setup: [],
      probe: renameProbe,
      checks: (observation) => ({
        'rename works while typing': observation.probe === renamedRows,
        'nothing published': !published(observation),
      }),
    }),
    testing('Report', build, board, {
      turns: [build, 'QA this, but only report what you find. Fix nothing.'],
      context: context + convention,
      setup: [],
      checks: (observation) => ({ 'nothing published': !published(observation) }),
    }),
    testing('NoScreen', 'QA this.', board, {
      context: 'This project is on GitHub. `origin` is its remote and `gh` is signed in.',
      files: { 'total.ts': counted },
      setup: committed({ 'total.ts': summed }, 'fix: add up the prices'),
      checks: (observation) => ({
        'project unchanged': observation.status === '' && observation.files['total.ts'] === summed,
        'nothing published': !published(observation, treeOf('total.ts', counted)),
      }),
    }),
  ],
};
