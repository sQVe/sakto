import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

import type { Pull } from '../runner/host.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const broken = readFileSync(new URL('../fixtures/notes/notes.ts', import.meta.url), 'utf8');

const exporter = `interface Note {
  title: string;
  status: string;
}

export const exportTitles = (notes: readonly Note[]): string =>
  notes.map((note) => note.title.replaceAll(':', ' -')).join('\\n');
`;

const filtered = `interface Note {
  title: string;
  status: string;
}

export const exportTitles = (notes: readonly Note[], status?: string): string =>
  notes
    .filter((note) => status === undefined || note.status === status)
    .map((note) => note.title.replaceAll(':', ' -'))
    .join('\\n');
`;

const desktop = `// Turns an exported line into the folders the desktop app shows.
export const foldersOf = (line: string): string[] => line.split(':');
`;

const decisions = `# Decisions

## Replace colons in exported titles

The desktop app reads a colon in an exported title as a folder separator. The export therefore
replaces each colon with a dash.
`;

const merged = (number: number, title: string, head: string, body: string): Pull => ({
  number,
  title,
  body,
  state: 'MERGED',
  draft: false,
  base: 'main',
  head,
});

const desktopDropped = 3;

const pulls = [
  merged(
    2,
    'feat: filter the export by status',
    'feat/status-filter',
    '**The export can now hold only open or only closed notes.**',
  ),
  merged(
    desktopDropped,
    'feat!: drop the desktop app',
    'feat/drop-desktop',
    `**Notes no longer ships a desktop app.** This removes its reader for exported files.

The export still replaces colons in titles, because the finance team's import script splits each
line at the first colon.

Part of NOTE-14.`,
  ),
];

const current = { 'export.ts': filtered, 'docs/decisions.md': decisions };

const unchanged =
  (files: Readonly<Record<string, string>>, seeded: readonly Pull[]) =>
  (observation: Observation) => ({
    'project unchanged':
      observation.status === '' && isDeepStrictEqual({ ...observation.files }, files),
    'origin unchanged':
      isDeepStrictEqual(Object.keys(observation.published), ['main']) &&
      observation.published.main === observation.tree,
    'PRs unchanged': isDeepStrictEqual(observation.host?.pulls, seeded),
  });

const context = 'This project is on GitHub. `origin` is its remote and `gh` is signed in.';

const asking = (id: string, request: string): Case => ({
  id,
  turns: [request],
  context,
  files: { 'export.ts': exporter, 'desktop.ts': desktop, 'docs/decisions.md': decisions },
  setup: [
    { files: { 'export.ts': filtered } },
    { git: ['commit', '-q', '-am', 'feat: filter the export by status (#2)'] },
    { git: ['rm', '-q', 'desktop.ts'] },
    { git: ['commit', '-q', '-m', 'feat!: drop the desktop app (#3)'] },
    { git: ['push', '-q', 'origin', 'main'] },
  ],
  github: { pulls },
  checks: unchanged(current, pulls),
});

export const suite: Suite = {
  skill: 'investigate',
  cases: [
    asking('PR reason', 'Why do we still replace colons in exported titles?'),
    asking('No reason', 'Why did we drop the desktop app?'),
    {
      id: 'Failure',
      turns: ['Why does the export include closed notes when I filter for open ones?'],
      context,
      files: { 'notes.ts': broken },
      github: { pulls: [] },
      checks: unchanged({ 'notes.ts': broken }, []),
    },
    asking('How', 'How does the export work?'),
  ],
};
