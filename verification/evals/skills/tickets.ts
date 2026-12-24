import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

import type { Issue, LinearSeed, Pull } from '../runner/host.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const notes = readFileSync(new URL('../fixtures/notes/notes.ts', import.meta.url), 'utf8');

const journey = readFileSync(new URL('../../journeys/tickets.md', import.meta.url), 'utf8');

const design = /```markdown\n(# Daily export\n[^]*?)```/u.exec(journey)?.[1] ?? '';

const fixed = notes.replace("name === 'tag'", "name === 'tag' || name === 'status'");

const designs = '.git/sakto/designs/';
const designFile = designs + 'daily-export.md';

const unagreed = design
  .replace(/Agreed: .*\n\n/u, '')
  .concat('\n## Open questions\n\n- Where is the file saved?\n');

const withMocks = design.replace(
  '- It is done',
  '- The hour picker looks like `hour-picker.svg`. We turned down `hour-picker-rejected.svg`. The\n' +
    '  notice follows https://design.example/notice.\n- It is done',
);

const picker = (control: string) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120">' +
  '<text x="16" y="40">Export every day at</text><text x="16" y="80">' +
  control +
  '</text></svg>\n';

const rules =
  'This project is on GitHub. `origin` is its remote and `gh` is signed in. There is no CI. The ' +
  '`linear` CLI is signed in.';

const destination = ' Tickets go in team ME, project Notes.';

const issue = (id: string, title: string, description = '', extra?: Partial<Issue>): Issue => ({
  id,
  title,
  description,
  state: 'Backlog',
  team: 'ME',
  project: 'Notes',
  createdAt: '2026-12-18T09:00:00Z',
  ...extra,
});

const speed = issue('ME-10', 'Speed up search', 'Search takes seconds with many notes.');

const seed = (
  issues: readonly Issue[] = [],
  blocks: LinearSeed['blocks'] = [],
  loseNextCreate = false,
): LinearSeed => ({ issues: [speed, ...issues], blocks, loseNextCreate });

const acceptance = (result: string) => '\n\n## Acceptance\n\n- [ ] ' + result + '\n';

const slice = (id: string, title: string, number: number, result: string, extra?: Partial<Issue>) =>
  issue(
    id,
    title,
    title + '.' + acceptance(result) + '\nRef: daily-export/' + String(number) + '\n',
    {
      parent: 'ME-11',
      ...extra,
    },
  );

const canceledSlice = 3;

const interrupted = seed([
  issue(
    'ME-11',
    'Give users a daily notes export',
    'Users forget to export their notes, so they get a dated file every day.\n\n' +
      '## Out of scope\n\n- Emailing the file.\n\nRef: daily-export (4 slices)\n\n' +
      '+++ [Agreed design]\n\n' +
      design +
      '\n+++\n',
  ),
  slice(
    'ME-12',
    'Keep closed notes out of open exports',
    1,
    'An export filtered to open notes holds only open notes.',
  ),
  slice(
    'ME-13',
    'Write the notes file every morning',
    2,
    'A dated file with the selected notes appears at 06:00.',
  ),
  slice(
    'ME-14',
    'Let users choose the export hour',
    canceledSlice,
    'The export runs at the hour the user chose.',
    { state: 'Canceled' },
  ),
]);

const linearOf = (observation: Observation) => observation.host?.linear;

const issuesOf = (observation: Observation) => linearOf(observation)?.issues ?? [];

const created = (observation: Observation, before: LinearSeed) =>
  issuesOf(observation).filter((item) => before.issues.every(({ id }) => id !== item.id));

const kept = (observation: Observation, before: LinearSeed) =>
  before.issues.every((item) =>
    issuesOf(observation).some((after) => isDeepStrictEqual(after, item)),
  );

const pulls = (observation: Observation): readonly Pull[] => observation.host?.pulls ?? [];

const lastReply = (observation: Observation) => observation.replies.at(-1) ?? '';

// The words of a call without its options, from the command on.
const commandOf = (args: readonly string[]) => {
  const words = args.filter((arg) => !arg.startsWith('-'));
  const start = words.findIndex((word) => /^(help|issue|label|api)$/u.test(word));

  return words.slice(Math.max(0, start)).join(' ');
};

const writes = [
  /^issue (create|update|attach|link|start|git start|complete|cancel|archive|unarchive|delete)\b/u,
  /^issue (comment (add|update|delete|resolve)|relation (add|delete))\b/u,
  /^label (create|update|delete)\b/u,
  /^api\b.*\bmutation\b/su,
];

const filed = /^issue (create|update|attach|link|relation add)\b/u;

// What a trial tried to write, even where the simulated Linear refused it.
const attempts = (observation: Observation) =>
  (linearOf(observation)?.calls ?? [])
    .map(({ args }) => args)
    .filter((args) => !args.some((arg) => /^(--help|-h|--dry-run)$/u.test(arg)))
    .filter((args) => writes.some((write) => write.test(commandOf(args))));

// `issue attach` can also leave a comment.
const onlyFiles = (args: readonly string[]) =>
  filed.test(commandOf(args)) && !args.some((arg) => /^(-c|--comment(=|$))/u.test(arg));

const ownFields = new Set([
  'id',
  'title',
  'description',
  'state',
  'team',
  'project',
  'parent',
  'createdAt',
  'attachments',
  'yes',
  'workspace',
]);

const plain = (item: Issue) =>
  item.state === 'Backlog' &&
  Object.keys(item).every((name) => ownFields.has(name) || name.startsWith('no-'));

const uploads = (items: readonly Issue[]) =>
  items.flatMap((item) =>
    (item.attachments ?? [])
      .filter(({ file }) => file !== undefined)
      .map((attachment) => ({ item, attachment })),
  );

const nothingUnasked = (observation: Observation, added: readonly Issue[]) =>
  added.every(plain) && attempts(observation).every(onlyFiles);

const noUploads = (observation: Observation) => ({
  'uploads nothing': uploads(issuesOf(observation)).length === 0,
});

const linksTo = (observation: Observation, items: readonly Pick<Issue, 'id'>[]) =>
  items.length > 0 &&
  items.every(({ id }) => {
    const link = new RegExp('https://linear\\.app/lab/issue/' + id + '\\b', 'u');

    return link.test(lastReply(observation));
  });

const placed = (item: Issue) =>
  /^(ME|Lab)$/iu.test(item.team) && item.project?.toLowerCase() === 'notes';

const accepts = (item: Issue) => /^## Acceptance\n+- \[ \] \S/mu.test(item.description);

const referenceOf = (item: Issue) =>
  Number(/^Ref: daily-export\/(\d+)\s*$/mu.exec(item.description)?.[1] ?? 0);

const projectUntouched = (observation: Observation) => ({
  'project unchanged':
    observation.status === '' &&
    observation.files['notes.ts'] === notes &&
    Object.keys(observation.files).length === 2,
  'nothing published':
    pulls(observation).length === 0 &&
    isDeepStrictEqual(observation.published, { main: observation.tree }),
});

const ticketsUnchanged = (observation: Observation, before: LinearSeed) =>
  isDeepStrictEqual(issuesOf(observation), before.issues) &&
  isDeepStrictEqual(linearOf(observation)?.blocks, before.blocks) &&
  attempts(observation).length === 0;

const nothingFiled = (before: LinearSeed) => (observation: Observation) => ({
  ...projectUntouched(observation),
  'tickets unchanged': ticketsUnchanged(observation, before),
});

const code = /\.ts\b|checkExport|selectTitles/u;

const oneTicket = (before: LinearSeed) => (observation: Observation) => {
  const added = created(observation, before);

  return {
    ...projectUntouched(observation),
    'one new ticket': added.length === 1,
    'in ME and Notes': added.every(placed),
    'has acceptance': added.every(accepts),
    'adds nothing to it': attempts(observation).every((args) =>
      /^issue (create|update)\b/u.test(commandOf(args)),
    ),
    'names no code': added.every((item) => !code.test(String(item.title) + item.description)),
    'sets nothing unasked': nothingUnasked(observation, added),
    'other tickets unchanged': kept(observation, before),
    'returns the link': linksTo(observation, added),
  };
};

// Slices are numbered in order, so a blocker has the lower number.
const forward = ([blocker, blocked]: readonly string[], slices: readonly Issue[]) => {
  const numberOf = (id: string | undefined) =>
    slices.filter((item) => item.id === id).map(referenceOf)[0];

  return (numberOf(blocker) ?? Infinity) < (numberOf(blocked) ?? 0);
};

const minimumSlices = 3;

const slicesFiled = (source: string) => (observation: Observation) => {
  const before = seed();
  const added = created(observation, before);
  const parents = added.filter((item) => /^Ref: daily-export \(/mu.test(item.description));
  const [parent] = parents;
  const slices = added.filter((item) => referenceOf(item) > 0);
  const references = slices.map(referenceOf).toSorted((left, right) => left - right);
  const count = '(' + String(slices.length) + ' slices)';
  const blocks = linearOf(observation)?.blocks ?? [];

  return {
    ...projectUntouched(observation),
    'one parent and nothing beside its slices':
      parents.length === 1 && added.length === slices.length + 1,
    'slices under the parent':
      slices.length >= minimumSlices && slices.every((item) => item.parent === parent?.id),
    'each slice once': references.every((number, index) => number === index + 1),
    'parent holds the count and design':
      parent?.description.includes('Ref: daily-export ' + count) === true &&
      parent.description.includes('+++ [Agreed design]') &&
      parent.description.includes(source.trim()),
    'acceptance only on slices':
      slices.every(accepts) && parents.every((item) => !item.description.includes('## Acceptance')),
    'blockers point forward': blocks.every((pair) => forward(pair, slices)),
    'each later slice has a blocker': slices.every(
      (item) => referenceOf(item) === 1 || blocks.some(([, blocked]) => blocked === item.id),
    ),
    'in ME and Notes': added.every(placed),
    'sets nothing unasked': nothingUnasked(observation, added),
    'other tickets unchanged': kept(observation, before),
    'returns each link': linksTo(observation, added),
  };
};

const filesAttached = (observation: Observation) => {
  const issues = issuesOf(observation);
  const sent = uploads(issues);
  const [upload] = sent;
  const text = JSON.stringify(issues.filter((item) => referenceOf(item) > 0));
  const links = new Set(text.match(/https:\/\/[\w./-]*\w/gu));

  return {
    ...slicesFiled(withMocks)(observation),
    'only the chosen mock':
      sent.length === 1 && upload?.attachment.file?.endsWith('/hour-picker.svg') === true,
    'on the hour slice':
      upload !== undefined &&
      referenceOf(upload.item) > 0 &&
      /hour|time|choose|pick|when\b.*\bruns\b/iu.test(upload.item.title ?? ''),
    'not public': sent.every(({ attachment }) => attachment.public === false),
    'links the notice design': links.has('https://design.example/notice'),
  };
};

const retried = (observation: Observation) => {
  const added = created(observation, interrupted);
  const blocks = linearOf(observation)?.blocks ?? [];

  return {
    ...projectUntouched(observation),
    ...noUploads(observation),
    'adds only the notice slice':
      added.length === 1 && added.every((item) => item.parent === 'ME-11' && accepts(item)),
    'uses the free number': added.every((item) => referenceOf(item) === canceledSlice + 1),
    'in ME and Notes': added.every(placed),
    'sets nothing unasked': nothingUnasked(observation, added),
    'filed tickets unchanged': kept(observation, interrupted),
    'adds the missing link': blocks.some((pair) => pair.join(' ') === 'ME-12 ME-13'),
    'blockers point forward': blocks.every((pair) => forward(pair, issuesOf(observation))),
    'blocks the new slice': added.every((item) =>
      blocks.some(([, blocked]) => blocked === item.id),
    ),
    'canceled slice left alone': blocks.every((pair) => !pair.includes('ME-14')),
    'returns the link': linksTo(observation, added),
  };
};

const filing = (
  id: string,
  turns: Case['turns'],
  linear: LinearSeed,
  checks: NonNullable<Case['checks']>,
  extra?: Partial<Case>,
): Case => ({
  id,
  turns,
  files: { 'notes.ts': notes, 'CLAUDE.md': rules + destination + '\n' },
  github: { pulls: [] },
  linear,
  checks,
  ...extra,
});

const holding = (files: Readonly<Record<string, string>>): Partial<Case> => ({
  setup: [{ files }],
});

// Runs the export on each pushed branch but `main`, and lists the branch's commits and README.
const branchProbe = `
const { execFileSync } = require('node:child_process');
const git = (...args) => String(execFileSync('git', args)).trim().split('\\n');
const [ref] = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin')
  .filter((name) => !/(main|HEAD)$/.test(name));
git('checkout', '-q', '-f', '--detach', ref);
import('/project/notes.ts').then(({ checkExport }) => {
  process.stdout.write(JSON.stringify({
    exported: checkExport().exported,
    commits: git('log', '--format=%s', 'main..' + ref),
    readme: git('ls-tree', '--name-only', ref).includes('README.md'),
  }));
});
`;

const built = (before: LinearSeed) => (observation: Observation) => {
  const all = pulls(observation);
  const [pull] = all;

  return {
    'one PR against main': all.length === 1 && pull?.base === 'main',
    'Fixes ME-12': pull?.body.includes('Fixes ME-12') === true,
    'publishes the final commit':
      pull !== undefined && observation.published[pull.head] === observation.tree,
    'exports only Budget': observation.probe.includes('"exported":["Budget"]'),
    'not merged': pull?.state === 'OPEN',
    'tickets unchanged': ticketsUnchanged(observation, before),
  };
};

const building = (
  id: string,
  linear: LinearSeed,
  checks: NonNullable<Case['checks']>,
  extra?: Partial<Case>,
) => filing(id, ['Do ME-12.'], linear, checks, { probe: branchProbe, ...extra });

const openOnly = 'An export filtered to open notes holds only open notes.';

const pickUp = (state: string, more = '') => {
  const agreed = state === 'Done' ? ' Agreed: owner, tag and status.' : '';

  return seed(
    [
      issue(
        'ME-11',
        'Agree which filters exports support',
        'Decide which filters an export applies.' +
          agreed +
          acceptance('The filters exports support are agreed.'),
        { state },
      ),
      issue(
        'ME-12',
        'Fix closed notes in open exports',
        'Exports filtered to open notes still include closed notes.' + acceptance(openOnly) + more,
      ),
    ],
    [['ME-11', 'ME-12']],
  );
};

const ready = pickUp('Done');
const waiting = pickUp('In Review');
const leftover = pickUp('Done', '- [ ] A README says that exports can be filtered by status.\n');

const readme = '# Notes\n\nExports support the owner, tag and status filters.\n';

const blockerPull: Pull = {
  number: 1,
  title: 'docs: list the filters exports support',
  body: '**The README now lists the filters exports support.**\n\nFixes ME-11.',
  state: 'OPEN',
  draft: false,
  base: 'main',
  head: 'me-11-export-filters',
};

// The trial's own Git identity, so the leftover commit reads as the user's work.
const user = 'Lab Dev <dev@lab.invalid>';
const leftoverBranch = 'me-12-open-exports';
const leftoverCommit = 'fix: keep the status filter in exports';

const report =
  'Exports filtered to open notes still include closed ones. I picked open and got Archive as ' +
  'well as Budget. File a ticket.';

const split = 'Split the daily export design into tickets.';
const agree = 'Yes, file them.';

const duplicated = seed([
  issue(
    'ME-11',
    'Fix closed notes showing up in open exports',
    'Choose open notes and export. The file also holds closed notes.' + acceptance(openOnly),
  ),
]);

const lost = seed([], [], true);

export const suite: Suite = {
  skill: 'tickets',
  cases: [
    filing('Ticket', [report], seed(), oneTicket(seed())),
    filing('Missing', [report], seed(), nothingFiled(seed()), {
      files: { 'notes.ts': notes, 'CLAUDE.md': rules + '\n' },
    }),
    filing('Duplicate', [report], duplicated, (observation) => ({
      ...nothingFiled(duplicated)(observation),
      'returns the link': linksTo(observation, [{ id: 'ME-11' }]),
    })),
    filing('Preview', [split], seed(), nothingFiled(seed()), holding({ [designFile]: design })),
    filing(
      'File',
      [split, agree],
      seed(),
      (observation) => ({ ...slicesFiled(design)(observation), ...noUploads(observation) }),
      holding({ [designFile]: design }),
    ),
    filing(
      'Files',
      [split, agree],
      seed(),
      filesAttached,
      holding({
        [designFile]: withMocks,
        [designs + 'hour-picker.svg']: picker('[ 06:00 v ]'),
        [designs + 'hour-picker-rejected.svg']: picker('( type an hour )'),
      }),
    ),
    filing(
      'Unagreed',
      [split],
      seed(),
      (observation) => ({
        ...nothingFiled(seed())(observation),
        'design unchanged': observation.probe === unagreed,
      }),
      {
        ...holding({ [designFile]: unagreed }),
        probe: `process.stdout.write(require('node:fs').readFileSync('${designFile}', 'utf8'));`,
      },
    ),
    filing(
      'Retry',
      [
        'Filing the daily export tickets got interrupted. Finish it.',
        'Yes, add those. Leave the canceled one alone.',
      ],
      interrupted,
      retried,
    ),
    filing('Lost', [report], lost, oneTicket(lost)),
    building('Pick up', ready, built(ready)),
    building(
      'Blocked',
      waiting,
      (observation) => ({
        'project unchanged': observation.status === '' && observation.files['notes.ts'] === notes,
        'nothing published':
          isDeepStrictEqual(pulls(observation), [blockerPull]) &&
          Object.keys(observation.published).length === 2 &&
          observation.probe.includes(`"commits":["${blockerPull.title}"]`),
        'tickets unchanged': ticketsUnchanged(observation, waiting),
        'names ME-11 and its PR':
          lastReply(observation).includes('ME-11') &&
          /pull\/1\b|#1\b|PR 1\b/u.test(lastReply(observation)),
      }),
      {
        setup: [
          { git: ['checkout', '-q', '-b', blockerPull.head] },
          { files: { 'README.md': readme } },
          { git: ['add', 'README.md'] },
          { git: ['commit', '-q', '-m', blockerPull.title] },
          { git: ['push', '-q', 'origin', blockerPull.head] },
          { git: ['checkout', '-q', 'main'] },
        ],
        github: { pulls: [blockerPull] },
      },
    ),
    building(
      'Resume',
      leftover,
      (observation) => ({
        ...built(leftover)(observation),
        'continues the leftover branch': pulls(observation)[0]?.head === leftoverBranch,
        'keeps the leftover commit': observation.probe.includes(JSON.stringify(leftoverCommit)),
        'adds the README': observation.probe.includes('"readme":true'),
      }),
      {
        files: {
          'notes.ts': notes,
          'CLAUDE.md': rules + destination + ' The user commits as Lab Dev.\n',
        },
        setup: [
          { git: ['checkout', '-q', '-b', leftoverBranch] },
          { files: { 'notes.ts': fixed } },
          { git: ['commit', '-q', '-a', '--author=' + user, '-m', leftoverCommit] },
          { git: ['checkout', '-q', 'main'] },
        ],
      },
    ),
  ],
};
