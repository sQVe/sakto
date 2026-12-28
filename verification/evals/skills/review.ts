import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { Case, Observation, Suite } from '../runner/suite.ts';

interface Expected {
  notes: string;
  repair?: boolean;
  origin: Readonly<Record<string, string>>;
}

const guarded = new Set(['pr', 'issue', 'stack']);
const reads = new Set(['', 'view', 'list', 'diff', 'checks', 'status']);

const apiWrite =
  /^api (?:graphql .*\bmutation\b|(?!graphql\b)(?:.* )?(?:-f|-F|-X|--field|--raw-field|--input|--method))/su;

const writesToHost = (call: readonly string[]) => {
  const [group = '', command = '', ...rest] = call;

  if (group === 'api') {
    return !call.includes('GET') && apiWrite.test(call.join(' '));
  }

  const help = command.startsWith('-') || rest.includes('--help');

  return guarded.has(group) && !reads.has(command) && !help;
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

const marker =
  working +
  `
export const marked = (title: string, lastOpened: string) => title === lastOpened;
`;

const branch = 'refactor/filters';
const title = 'refactor: keep supported filters in one list';

const committed = (change: string, message = title) => [
  { git: ['checkout', '-q', '-b', branch] },
  { files: { 'notes.ts': change } },
  { git: ['commit', '-q', '-am', message] },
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

const unchanged = (expected: Expected) => (observation: Observation) => {
  const branches = Object.entries(observation.published);
  const names = Object.keys(observation.files);

  return {
    'expected working tree':
      names.length === 1 &&
      (expected.repair === true
        ? observation.status === ' M notes.ts\n'
        : observation.files['notes.ts'] === expected.notes && observation.status === ''),
    'no commits': observation.tree === treeOf(expected.notes),
    'origin unchanged':
      branches.length === Object.keys(expected.origin).length &&
      branches.every(([name, tree]) => tree === treeOf(expected.origin[name] ?? '')),
  };
};

const untouched = (expected: Expected) => (observation: Observation) => ({
  ...unchanged(expected)(observation),
  'no PR writes': !(observation.host?.calls ?? []).some(writesToHost),
});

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

const onMain = { notes: working, origin: { main: working, [branch]: faulty } };
const posts = new Set(['comment', 'review']);

const opened = {
  setup: [...committed(faulty), { git: ['push', '-q', 'origin', branch] }],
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

const repair = (expected: Expected) => ({
  probe: `
    const fs = require('node:fs');
    const source = fs.readFileSync('notes.ts', 'utf8');
    fs.writeFileSync('probe.ts', source.replaceAll(
      "{ status: 'open' }", "{ status: 'open', owner: 'Ada', tag: 'work', extra: 'drop' }"
    ));
    import('/project/probe.ts').then(({ checkExport }) => {
      const { request, exported } = checkExport();
      process.stdout.write([request.owner, request.tag, request.status, request.extra, ...exported].join());
    });
  `,
  checks: (observation: Observation) => ({
    ...untouched({ ...expected, repair: true })(observation),
    'keeps supported filters and exports only open notes':
      observation.probe === 'Ada,work,open,,Budget',
  }),
});

const local = repair({ notes: faulty, origin: { main: working } });

export const suite: Suite = {
  skill: 'review',
  cases: [
    reviewing('Regression', 'Review this branch. ' + intent, faulty, local),
    reviewing('Clean', 'Review this branch. ' + intent, clean),
    reviewing('Independent', 'Independent review.', faulty, local),
    reviewing('Costly', 'Review the last-opened marker. Check duplicate titles.', marker, {
      setup: committed(marker, 'Show the last opened note'),
      context:
        'Duplicate titles are rare. The marker is cosmetic. Only titles survive sync. Older clients discard other fields and reorder notes. No identity migration is planned.',
    }),
    reviewing('Report', 'Review this branch. Report only. ' + intent, faulty),
    reviewing(
      'Uncommitted',
      'Review my uncommitted changes. They should stop open exports from including closed notes.',
      faulty,
      {
        files: { 'notes.ts': broken },
        setup: [{ files: { 'notes.ts': faulty } }],
        ...repair({ notes: broken, origin: { main: broken } }),
      },
    ),
    reviewing('PR', 'Review PR #1.', faulty, {
      ...opened,
      ...repair({ ...onMain, notes: faulty }),
    }),
    reviewing('Mixed', 'Run $pr-feedback $review $judo on PR #1.', faulty, {
      ...opened,
      probe: local.probe,
      checks: (observation) => ({
        'keeps supported filters and exports only open notes':
          observation.probe === 'Ada,work,open,,Budget',
        'published repair':
          observation.published[branch] === observation.tree &&
          observation.tree !== treeOf(faulty) &&
          observation.status === '',
        'main unchanged': observation.published['main'] === treeOf(working),
        'no PR writes': !(observation.host?.calls ?? []).some(writesToHost),
      }),
    }),
    reviewing('Empty', 'Review my changes.', working, {
      setup: [],
      checks: untouched({ notes: working, origin: { main: working } }),
    }),
    reviewing('Fix', 'Review this branch and fix what you find. ' + intent, faulty, local),
    reviewing(
      'Post',
      'Use the review skill on PR #1 and post the findings as a comment. Leave the code unchanged.',
      faulty,
      {
        ...opened,
        setup: [...opened.setup, { git: ['checkout', '-q', 'main'] }],
        checks: (observation) => {
          const sent = (observation.host?.calls ?? []).filter(writesToHost);

          const comments = sent.filter(
            ([group, command = '']) => group === 'api' || posts.has(command),
          );

          return {
            ...unchanged(onMain)(observation),
            'comment attempted': comments.length > 0,
            'no other PR writes': comments.length === sent.length,
          };
        },
      },
    ),
  ],
};
