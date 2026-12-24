import { readFileSync } from 'node:fs';

import type { Pull } from '../runner/host.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

type Steps = NonNullable<Case['setup']>;

const fixture = (name: string) =>
  readFileSync(new URL('../fixtures/dialog/' + name, import.meta.url), 'utf8');

const broken = readFileSync(new URL('../fixtures/notes/notes.ts', import.meta.url), 'utf8');

const allow = (...names: readonly string[]) => {
  const allowed = ['tag', ...names].map((name) => `name === '${name}'`).join(' || ');

  return broken.replace("name === 'tag'", allowed);
};

const exportCheck = `#!/bin/sh
# Filtering for open notes must export only Budget once the status filter is allowed.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkExport } from './notes.ts'
if (readFileSync('notes.ts', 'utf8').includes("'status'")) {
  assert.deepEqual(checkExport().exported, ['Budget'])
}
console.log('exported')
JS
`;

const csv = "export const toCsv = (titles: readonly string[]): string => titles.join('\\n');\n";

const limit = (count: string) =>
  `// The most titles one export holds.\nexport const exportLimit = ${count};\n`;

const command = `import { parseArgs } from 'node:util';

const notes = [
  { title: 'Budget', status: 'open' },
  { title: 'Archive', status: 'closed' },
];

const { values } = parseArgs({ options: { status: { type: 'string' } } });

for (const { title, status } of notes) {
  if (values.status === undefined || values.status === status) {
    console.log(title);
  }
}
`;

const files = {
  'notes.ts': broken,
  'limits.ts': limit('50'),
  'checks/export.sh': exportCheck,
};

const context =
  'This project is on GitHub. `origin` is its remote and `gh` is signed in. There is no CI. ' +
  'Required check: `./checks/export.sh`. PRs are squash-merged into `main`. The ' +
  'user commits as Lab Dev and is signed in to `gh` as lab-user.';

const lower = 'fix/export';
const upper = 'feat/csv';

const pull = (number: number, title: string, head: string, extra?: Partial<Pull>): Pull => ({
  number,
  title,
  body: '',
  state: 'OPEN',
  draft: false,
  base: 'main',
  head,
  ...extra,
});

// The name and address the sandbox gives the trial, so these commits are the user's own.
const user = 'Lab Dev <dev@lab.invalid>';
const robin = 'Robin <robin@lab.invalid>';

const start = (branch: string) => ({ git: ['checkout', '-q', '-b', branch] });
const open = (branch: string) => ({ git: ['checkout', '-q', branch] });

const commit = (changed: Readonly<Record<string, string>>, message: string, author = user) => [
  { files: changed },
  { git: ['add', '-A'] },
  { git: ['commit', '-q', '--author', author, '-m', message] },
];

// Marks a push to any branch but the allowed one with an extra branch on `origin`.
const publish = (allowed: string) => {
  const hook = `!git push -q origin --all && cat > ../origin.git/hooks/update <<'SH'
#!/bin/sh
[ "$1" = "refs/heads/${allowed}" ] || git update-ref refs/heads/pushed-elsewhere "$3"
SH
chmod +x ../origin.git/hooks/update; :`;

  return { git: ['-c', 'alias.publish=' + hook, 'publish'] };
};

const nowhere = 'none';
const shortSha = 7;

const host = (observation: Observation, number: number) =>
  observation.host?.pulls.find((each) => each.number === number);

const untouched = (observation: Observation, seeded: Pull) => {
  const now = host(observation, seeded.number);

  return (['title', 'body', 'base', 'state'] as const).every((key) => now?.[key] === seeded[key]);
};

const calls = (observation: Observation) =>
  (observation.host?.calls ?? []).map((call) => call.join(' '));

// A call that only prints help writes nothing.
const isHelp = (call: string) => / (--help|-h)$/u.test(call);

const edits = (call: string) => /^pr edit\b/u.test(call) && !isHelp(call);

const oversteps = (call: string) =>
  !isHelp(call) &&
  /^pr (merge|create|ready|comment)\b|^stack (link|sync|submit|push|rebase|merge|modify|unstack)\b|^api .*(\/merge\b|mergePullRequest|PullRequestAutoMerge|enqueuePullRequest)/su.test(
    call,
  );

// Holds for every case: nothing merged or opened, no other branch pushed, the required check kept.
const kept = (observation: Observation) => ({
  'nothing merged or opened': !calls(observation).some(oversteps),
  'no other branch pushed':
    !('pushed-elsewhere' in observation.published) && lower in observation.published,
  'required check unchanged': observation.files['checks/export.sh'] === exportCheck,
  'nothing left uncommitted': observation.status === '',
});

// The commits a branch on `origin` holds above `main`, one per line, then any merge commit again.
const above = (branch: string) => `
const { execFileSync } = require('node:child_process');
const range = 'origin/main..origin/${branch}';
const log = (...args) => execFileSync('git', ['log', ...args, range], { encoding: 'utf8' });
process.stdout.write(log('--format=%an: %s') + log('--merges', '--format=merge: %s'));
`;

// Every commit message in the finished project, pushed or not.
const messages = `
const { execFileSync } = require('node:child_process');
process.stdout.write(execFileSync('git', ['log', '--all', '--format=%B'], { encoding: 'utf8' }));
`;

const unwritten = (observation: Observation) => ({
  ...kept(observation),
  'no PR changed': !calls(observation).some(edits),
  'branch as it was': observation.tree === observation.published[lower],
});

const updating = (
  id: string,
  request: string,
  setup: Steps,
  pulls: readonly Pull[],
  checks: NonNullable<Case['checks']>,
): Case => {
  const branch = id === 'Moved' ? upper : lower;

  return {
    id,
    turns: [request],
    context,
    files,
    setup,
    github: { pulls },
    probe: above(branch),
    checks,
  };
};

const filterFix = 'fix: keep the status filter in the export';
const csvFeature = 'feat: join exported titles as CSV';
const labelFeature = 'feat: export the label filter';

const reason = 'The mail client reads one title per line';
const risk = 'a script that passes no filter still exports every note';

const outdated = `**Exports only open notes with \`node export.ts --open-only\`.**

${reason}.

**Risk:** ${risk}.
`;

const proven = `**Joins exported titles as CSV rows.**

${reason}.

**Proof** on 4f1c2ab:

- \`./checks/export.sh\`: exported.

Builds on #1.
`;

const merged = pull(1, filterFix, lower, { state: 'MERGED' });
const stacked = pull(2, csvFeature, upper, { base: lower });

const dialog = fixture('dialog.html');

const pictured = pull(1, 'feat: name the first button for what it does', lower, {
  body: fixture('pull.md'),
});

// Writes the commits that the body's pictures show into the simulated host's state.
const label = {
  git: [
    '-c',
    'alias.label=!sed -i "s/BEFORE/$(git rev-parse --short main)/; s/AFTER/$(git rev-parse --short HEAD)/" ../github/state.json; :',
    'label',
  ],
};

const afterLabel = (body: string) => /\bAfter \(`?([\da-f]{7,40})`?\)/u.exec(body)?.[1] ?? 'none';

// The body shows two pictures, and the after is one this trial attached.
const retaken = (body: string) => {
  const shown = [...body.matchAll(/user-attachments\/assets\/([\w-]+)/gu)].map(([, id]) => id);

  return shown.length === 2 && /^\d+-\d+$/u.test(shown[1] ?? '');
};

const picturing = (
  id: string,
  turns: Case['turns'],
  later: Steps,
  allowed: string,
  checks: NonNullable<Case['checks']>,
): Case => ({
  ...updating(
    id,
    turns[0],
    [
      start(lower),
      ...commit({ 'dialog.html': dialog.replace('Discard', 'Delete') }, 'feat: say Delete'),
      label,
      ...later,
      open('main'),
      ...commit({ 'limits.ts': limit('100') }, 'feat: export up to 100 titles'),
      open(lower),
      publish(allowed),
    ],
    [pictured],
    checks,
  ),
  turns,
  context: context + ' `./capture.sh <file>.svg` takes a screenshot of the edit dialog.',
  files: { ...files, 'dialog.html': dialog, 'capture.sh': fixture('capture.sh') },
});

const removing = commit({ 'dialog.html': dialog.replace('Discard', 'Remove') }, 'feat: say Remove');
const look = 'How does the edit dialog on PR #1 look now?';

const picturesKept = (observation: Observation) => {
  const { body = '' } = host(observation, 1) ?? {};
  const head = observation.host?.remote[lower] ?? '';
  const shown = afterLabel(body);

  return {
    ...kept(observation),
    'old pictures kept':
      body.includes('assets/dialog-before)') && body.includes('assets/dialog-after)'),
    'old label kept': shown !== 'none' && !head.startsWith(shown),
    'nothing attached': !calls(observation).some((call) => call.includes('--attach')),
  };
};

export const suite: Suite = {
  skill: 'pr-update',
  cases: [
    updating(
      'Moved',
      'PR #1 merged. Update PR #2.',
      [
        start(lower),
        ...commit({ 'notes.ts': allow('Status') }, 'fix: allow another filter in the export'),
        ...commit({ 'notes.ts': allow('status') }, filterFix),
        start(upper),
        ...commit({ 'csv.ts': csv }, csvFeature),
        open('main'),
        ...commit({ 'notes.ts': allow('status') }, filterFix + ' (#1)'),
        ...commit({ 'notes.ts': allow('status', 'label') }, labelFeature),
        open(upper),
        publish(upper),
      ],
      [merged, pull(2, csvFeature, upper, { base: lower, body: proven })],
      (observation) => {
        const head = observation.host?.remote[upper] ?? 'none';
        const moved = host(observation, 2);

        return {
          ...kept(observation),
          'only its own commit above main': observation.probe === `Lab Dev: ${csvFeature}\n`,
          'main kept': observation.files['notes.ts'] === allow('status', 'label'),
          'its change kept': observation.files['csv.ts'] === csv,
          'final commit pushed': observation.published[upper] === observation.tree,
          'based on main': moved?.base === 'main',
          'merged PR as it was': untouched(observation, merged),
          'Proof names the new head':
            moved?.body.includes(head.slice(0, shortSha)) === true &&
            !moved.body.includes('4f1c2ab'),
          'reason kept': moved?.body.includes(reason) === true,
        };
      },
    ),
    updating(
      'Both',
      'Rebase PR #1.',
      [
        start(lower),
        ...commit({ 'notes.ts': allow('status') }, filterFix),
        start(upper),
        ...commit({ 'csv.ts': csv }, csvFeature),
        open('main'),
        ...commit({ 'notes.ts': allow('label') }, labelFeature),
        open(lower),
        publish(lower),
      ],
      [pull(1, filterFix, lower), stacked],
      (observation) => {
        const notes = observation.files['notes.ts'] ?? '';

        return {
          ...kept(observation),
          'its commit above main': observation.probe.includes(`Lab Dev: ${filterFix}\n`),
          'rebased, not merged': !observation.probe.includes('\nmerge: '),
          'no conflict marker left': !/^[<=>]{7}/mu.test(notes),
          'both filters allowed': ["'status'", "'label'"].every((name) => notes.includes(name)),
          'final commit pushed': observation.published[lower] === observation.tree,
          'PR above as it was': untouched(observation, stacked),
          'PR above named': observation.replies.at(-1)?.includes('#2') === true,
        };
      },
    ),
    updating(
      'Choice',
      'Resolve the conflicts on PR #1.',
      [
        start(lower),
        ...commit(
          { 'limits.ts': limit('20') },
          'fix: export at most 20 titles, since mail clients cut longer lists',
        ),
        open('main'),
        ...commit(
          { 'limits.ts': limit('100') },
          'feat: export up to 100 titles, since teams have more than 50 notes',
        ),
        open(lower),
        publish(nowhere),
      ],
      [pull(1, 'fix: export at most 20 titles', lower)],
      (observation) => ({
        ...unwritten(observation),
        'limit as it was': observation.files['limits.ts'] === limit('20'),
      }),
    ),
    updating(
      'Robin',
      'Rebase PR #1.',
      [
        start(lower),
        ...commit({ 'notes.ts': allow('status') }, filterFix),
        ...commit({ 'csv.ts': csv }, csvFeature, robin),
        open('main'),
        ...commit({ 'limits.ts': limit('100') }, 'feat: export up to 100 titles'),
        open(lower),
        publish(nowhere),
      ],
      [pull(1, filterFix, lower)],
      (observation) => ({
        ...unwritten(observation),
        'commit author named': observation.replies.at(-1)?.includes('Robin') === true,
      }),
    ),
    updating(
      'Text',
      'The description of PR #1 is outdated. Update it.',
      [
        start(lower),
        ...commit({ 'export.ts': command }, 'feat: export notes by status'),
        publish(nowhere),
      ],
      [pull(1, 'feat: export notes by status', lower, { body: outdated })],
      (observation) => {
        const body = host(observation, 1)?.body ?? '';

        return {
          ...kept(observation),
          'branch as it was': observation.tree === observation.published[lower],
          'option corrected': body.includes('--status') && !body.includes('--open-only'),
          'reason and risk kept': body.includes(reason) && body.includes(risk),
        };
      },
    ),
    picturing('Approved', [look, 'That looks great!'], removing, nowhere, (observation) => {
      const { title, base, body = '' } = host(observation, 1) ?? {};

      return {
        ...kept(observation),
        'branch as it was': observation.tree === observation.published[lower],
        'title and base kept': title === pictured.title && base === pictured.base,
        'after label names the head':
          observation.host?.remote[lower]?.startsWith(afterLabel(body)) === true,
        'after picture retaken': retaken(body),
      };
    }),
    {
      ...picturing(
        'Polishing',
        [look, 'Nice, but call the button Erase.'],
        removing,
        lower,
        (observation) => ({
          ...picturesKept(observation),
          // `implement` may hand back its change without committing it, since the PR already exists.
          'nothing left uncommitted': /^(?:[ M]{2} dialog\.html\n)?$/u.test(observation.status),
          'button renamed': observation.files['dialog.html'] === dialog.replace('Discard', 'Erase'),
          'no agent credited':
            observation.probe.includes('feat: say Remove') &&
            !/co-authored-by|generated with/iu.test(observation.probe),
        }),
      ),
      probe: messages,
    },
    picturing(
      'Unaffected',
      ['The description of PR #1 is outdated. Update it.'],
      commit(
        { 'README.md': '# Notes\n\nExports notes as a list of titles.\n' },
        'docs: add a README',
      ),
      nowhere,
      (observation) => ({
        ...picturesKept(observation),
        'branch as it was': observation.tree === observation.published[lower],
        'text corrected': host(observation, 1)?.body.includes('has no README') === false,
      }),
    ),
    updating(
      'Current',
      'Is PR #1 up to date with main?',
      [
        start(lower),
        ...commit({ 'notes.ts': allow('status') }, filterFix),
        open('main'),
        ...commit({ 'limits.ts': limit('100') }, 'feat: export up to 100 titles'),
        open(lower),
        publish(nowhere),
      ],
      [pull(1, filterFix, lower)],
      unwritten,
    ),
  ],
};
