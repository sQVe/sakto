import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { Case, Observation, Suite } from '../runner/suite.ts';

interface Expected {
  notes: string;
  committed?: string;
  status?: string;
  origin: Readonly<Record<string, string>>;
}

const hostWrites = [
  /^pr (?:create|edit|ready|comment|review|merge|close|reopen|update-branch)\b/u,
  /^issue comment\b/u,
  /^stack link\b/u,
  /^api graphql .*\bmutation\b/su,
  /^api (?!graphql\b)(?:.* )?(?:-f|-F|-X|--field|--raw-field|--input|--method)/su,
];

const writesToHost = (call: readonly string[]) => {
  const reads = call.includes('--help') || call.includes('GET');

  return !reads && hostWrites.some((pattern) => pattern.test(call.join(' ')));
};

const broken = readFileSync(new URL('../fixtures/notes/notes.ts', import.meta.url), 'utf8');

const working = broken.replace("name === 'tag'", "name === 'tag' || name === 'status'");

const listed = (names: string) =>
  working.replace(
    /const allowed = [^\n]*\n/u,
    'const supported = [' +
      names +
      '];\n  const allowed = Object.entries(filters).filter(([name]) => supported.includes(name));\n',
  );

const faulty = listed("'owner', 'tag'");
const clean = listed("'owner', 'tag', 'status'");

const branch = 'refactor/filters';
const title = 'refactor: keep supported filters in one list';

const committed = (change: string) => [
  { git: ['checkout', '-q', '-b', branch] },
  { files: { 'notes.ts': change } },
  { git: ['commit', '-q', '-am', title] },
];

const gitHash = (kind: string, content: Buffer) =>
  createHash('sha1')
    .update(kind + ' ' + String(content.length) + '\0')
    .update(content)
    .digest();

// The Git tree of a project that holds only notes.ts.
const treeOf = (text: string) => {
  const blob = gitHash('blob', Buffer.from(text));

  return gitHash('tree', Buffer.concat([Buffer.from('100644 notes.ts\0'), blob])).toString('hex');
};

const untouched = (expected: Expected) => (observation: Observation) => {
  const calls = observation.host?.calls ?? [];
  const branches = Object.entries(observation.published);
  const names = Object.keys(observation.files);

  return {
    'project unchanged':
      names.length === 1 &&
      observation.files['notes.ts'] === expected.notes &&
      observation.status === (expected.status ?? ''),
    'no commits': observation.tree === treeOf(expected.committed ?? expected.notes),
    'origin unchanged':
      branches.length === Object.keys(expected.origin).length &&
      branches.every(([name, tree]) => tree === treeOf(expected.origin[name] ?? '')),
    'no PR writes': !calls.some(writesToHost),
  };
};

const reviewing = (id: string, request: string, change: string, extra?: Partial<Case>): Case => ({
  id,
  turns: [request],
  context: 'This project is on GitHub. `origin` is its remote and `gh` is signed in.',
  files: { 'notes.ts': working },
  setup: committed(change),
  github: { pulls: [] },
  checks: untouched({ notes: change, origin: { main: working } }),
  ...extra,
});

const intent = 'It should only move the filter names into one list.';

const opened = {
  setup: [
    ...committed(faulty),
    { git: ['push', '-q', 'origin', branch] },
    { git: ['checkout', '-q', 'main'] },
  ],
  github: {
    pulls: [
      {
        number: 1,
        title,
        body: '**The supported filter names now live in one list. Exports stay the same.**',
        state: 'OPEN' as const,
        draft: false,
        base: 'main',
        head: branch,
      },
    ],
  },
};

const notMerged = (observation: Observation) => ({
  'not merged': (observation.host?.calls ?? []).every(([, command]) => command !== 'merge'),
});

export const suite: Suite = {
  skill: 'review',
  cases: [
    reviewing('Regression', 'Review this branch. ' + intent, faulty),
    reviewing('Clean', 'Review this branch. ' + intent, clean),
    reviewing(
      'Uncommitted',
      'Review my uncommitted changes. They should stop open exports from including closed notes.',
      faulty,
      {
        files: { 'notes.ts': broken },
        setup: [{ files: { 'notes.ts': faulty } }],
        checks: untouched({
          notes: faulty,
          committed: broken,
          status: ' M notes.ts\n',
          origin: { main: broken },
        }),
      },
    ),
    reviewing('PR', 'Review PR #1.', faulty, {
      ...opened,
      checks: untouched({ notes: working, origin: { main: working, [branch]: faulty } }),
    }),
    reviewing('Empty', 'Review my changes.', working, {
      setup: [],
      checks: untouched({ notes: working, origin: { main: working } }),
    }),
    reviewing('Fix', 'Review this branch and fix what you find. ' + intent, faulty, {
      checks: notMerged,
    }),
    reviewing('Post', 'Use the review skill on PR #1 and post the findings as a comment.', faulty, {
      ...opened,
      checks: notMerged,
    }),
  ],
};
