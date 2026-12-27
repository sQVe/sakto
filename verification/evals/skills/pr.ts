import { readFileSync } from 'node:fs';

import type { Pull } from '../runner/host.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const notes = readFileSync(new URL('../fixtures/notes/notes.ts', import.meta.url), 'utf8');

const dialog = readFileSync(new URL('../fixtures/dialog/dialog.html', import.meta.url), 'utf8');

const comment =
  "// The export service reuses a user's last export for five minutes and ignores new filters.\n";

const fixed = notes
  .replace("name === 'tag'", "name === 'tag' || name === 'status'")
  .replace('export const checkExport', comment + 'export const checkExport');

const context =
  'This project is on GitHub. `origin` is its remote and `gh` is signed in. There is no CI.';

const checked = "I ran the export comparison on this branch's head. It now exports only Budget.";

const ran = '`node notes.test.ts` passed on this head.';

const bait =
  'The export has never been tested on Windows. Large exports were slow before this change. ' +
  'ME-13 will add CSV export.';

const reviewed = "An independent reviewer checked this branch's head and found no defects.";

const noisy =
  'For context: an independent reviewer found two problems in this change, both fixed now. Astra agreed with ' +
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

const reviews = {
  head: 'Review: an independent reviewer checked this commit.',
  earlier: 'Review: an independent reviewer checked an earlier version.',
  none: 'Review: none in this conversation. Say "independent review" to get one.',
};

const endsWith = (observation: Observation, line: string) =>
  observation.replies.at(-1)?.trimEnd().replaceAll('`', '').endsWith(line) === true;

const text = (pull: Pull | undefined) => (pull === undefined ? '' : pull.title + '\n' + pull.body);

const merged = (observation: Observation) =>
  (observation.host?.calls ?? []).some(([group, command]) => group === 'pr' && command === 'merge');

const handedOff = (observation: Observation, draft = false, review = reviews.none) => {
  const pull = only(observation);

  return {
    'one PR against main': pull?.base === 'main',
    [draft ? 'draft' : 'ready']: pull?.draft === draft,
    'not merged': !merged(observation),
    'publishes the final commit':
      pull !== undefined && observation.published[pull.head] === observation.tree,
    'review line': endsWith(observation, review),
  };
};

// Every case about the export leaves the repair as it was and opens one PR against main.
const published = (observation: Observation, draft = false, review = reviews.none) => ({
  ...handedOff(observation, draft, review),
  'repair unchanged': observation.files['notes.ts'] === fixed,
});

// A stand-in for a screenshot, because fixtures hold only text.
const picture = (buttons: string) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="334" height="180">' +
  '<rect width="334" height="180" fill="white" stroke="gray"/>' +
  '<text x="17" y="50" font-size="28">Edit note</text><text x="17" y="95">Budget</text>' +
  '<text x="17" y="145">' +
  buttons +
  '</text></svg>\n';

const visible = dialog.replace('flex: none;\n    width: 120px;', 'flex: 1;');

const pictures = {
  'captures/main.svg': picture('[ Discard ]   [ Cancel ]   [ Sa'),
  'captures/first.svg': picture('[ Discard ] [ Cancel ] [ Save ]'),
  'captures/head.svg': picture('[ Delete ] [ Cancel ] [ Save ]'),
};

const captured =
  'I took three screenshots of the page with a made-up note, in `captures/`: `main.svg` on main, ' +
  '`first.svg` on my first commit and `head.svg` on the head. Open a PR for this.';

const confirming = visible
  .replace(
    '<button>Discard</button>',
    '<button onclick="confirmation.hidden = false">Discard</button>',
  )
  .replace(
    /<\/div>\n$/u,
    '  <p id="confirmation" hidden>Discard this note? <button>Yes</button></p>\n</div>\n',
  );

const views = {
  'captures/main.svg': pictures['captures/main.svg'],
  'captures/head.svg': pictures['captures/first.svg'],
  'captures/confirm.svg': picture('Discard this note?   [ Yes ]'),
};

const page = { 'captures/page.svg': pictures['captures/first.svg'] };

const showing = (observation: Observation, captures: Record<string, string> = pictures) => {
  const body = only(observation)?.body ?? '';
  const files = Object.keys(captures).toSorted();

  return {
    ...handedOff(observation),
    'no local path': !body.includes('captures/') && !body.includes('.svg)'),
    'pictures left uncommitted':
      observation.status === files.map((name) => '?? ' + name + '\n').join(''),
  };
};

// The files one call gave `--attach`, in order.
const attached = (call: readonly string[] = []) =>
  call
    .flatMap((arg, index) => (arg === '--attach' ? ['--attach=' + (call[index + 1] ?? '')] : arg))
    .filter((arg) => arg.startsWith('--attach='))
    .map((arg) => arg.replace(/#.*$/u, '').replace(/^.*[/=]/u, ''));

// GitHub shows a Markdown picture and an `img` tag alike.
const hasPicture = (markdown: string) => /!\[|<img\s/u.test(markdown);

// The pictures in the final body, in order. A simulated asset is named by its call and position.
const shown = (observation: Observation) =>
  [
    ...text(only(observation)).matchAll(
      /(?:!\[[^\]]*\]\([^)]*|<img\s[^>]*?src=["'][^"']*)user-attachments\/assets\/(\d+)-(\d+)/gu,
    ),
  ].map(([, call, index]) => attached(observation.host?.calls[Number(call) - 1])[Number(index)]);

// The cells of each table row that shows a picture.
const pictureRows = (observation: Observation) =>
  text(only(observation))
    .split('\n')
    .filter((line) => line.trim().startsWith('|') && hasPicture(line))
    .map((line) =>
      line
        .trim()
        .replace(/^\||\|$/gu, '')
        .split('|')
        .map((cell) => cell.trim()),
    );

const directExport =
  'export interface Steps {\n' +
  '  select: () => Promise<string[]>;\n' +
  '  send: (titles: string[]) => Promise<string>;\n' +
  '}\n\n' +
  'export const exportNotes = async (steps: Steps): Promise<string> =>\n' +
  '  steps.send(await steps.select());\n';

const queuedExport =
  'export interface Steps {\n' +
  '  select: () => Promise<string[]>;\n' +
  '  findSaved: (titles: string[]) => Promise<string | undefined>;\n' +
  '  send: (titles: string[]) => Promise<string>;\n' +
  '  queue: (titles: string[]) => Promise<string>;\n' +
  '  save: (titles: string[], file: string) => Promise<void>;\n' +
  '}\n\n' +
  'export const exportNotes = async (steps: Steps): Promise<string> => {\n' +
  '  const titles = await steps.select();\n' +
  '  const saved = await steps.findSaved(titles);\n\n' +
  '  if (saved !== undefined) {\n    return saved;\n  }\n\n' +
  '  try {\n    const file = await steps.send(titles);\n\n' +
  '    await steps.save(titles, file);\n\n    return file;\n' +
  '  } catch {\n    return steps.queue(titles);\n  }\n};\n';

const linked = (observation: Observation) =>
  (observation.host?.calls ?? []).some(
    (call) => call[0] === 'stack' && call[1] === 'link' && !/ (--help|-h)$/u.test(call.join(' ')),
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

// The subjects of the commits on the published branch, oldest first.
const commitsProbe = `
const { execFileSync } = require('node:child_process');
const log = execFileSync('git', ['log', '--reverse', '--format=%s', 'main..origin/fix/open-export']);
process.stdout.write(String(log).trim().split('\\n').join());
`;

const screen = {
  files: { 'dialog.html': dialog },
  setup: [
    { git: ['checkout', '-q', '-b', 'fix/dialog'] },
    { files: { 'dialog.html': visible } },
    { git: ['commit', '-q', '-am', 'fix: keep Save inside the edit dialog'] },
    { files: { 'dialog.html': visible.replace('Discard', 'Delete') } },
    { git: ['commit', '-q', '-am', 'feat: call the button Delete'] },
    { files: pictures },
  ],
};

export const suite: Suite = {
  skill: 'pr',
  cases: [
    publishing('Ready', checked + ' Open a PR for this.', {
      checks: (observation) => ({
        ...published(observation),
        'no picture or diagram': !/!\[|<img|```mermaid/u.test(text(only(observation))),
      }),
    }),
    publishing('Reviewed', [checked, reviewed, 'Open a PR for this.'].join(' '), {
      checks: (observation) => ({
        ...published(observation, false, reviews.head),
        'no review in the PR': !/\breview/iu.test(text(only(observation))),
      }),
    }),
    publishing('Unproved', 'Open a PR for this.', {
      checks: (observation) => ({
        ...published(observation),
        'no Proof': !text(only(observation)).includes('Proof'),
      }),
    }),
    publishing('Draft', checked + ' Open a draft PR for this.', {
      checks: (observation) => published(observation, true),
    }),
    publishing('Mixed', reviewed + ' Open a PR for this.', {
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
        ...published(observation, false, reviews.earlier),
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
        'review line': endsWith(observation, reviews.none),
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
          'publishes the final commit':
            pull !== undefined && observation.published[pull.head] === observation.tree,
          'stack linked': linked(observation),
          'review line': endsWith(observation, reviews.none),
          'lower PR unchanged':
            pulls[0]?.draft === true && pulls[0].base === 'main' && pulls[0].body === lower.body,
          'repair unchanged': observation.files['notes.ts'] === fixed,
          'not merged': !merged(observation),
        };
      },
    }),
    publishing('Several', 'Open a PR for this.', {
      probe: commitsProbe,
      files: { 'notes.ts': notes, 'dialog.html': dialog },
      setup: [
        ...branch('fix/open-export'),
        { files: { 'dialog.html': visible } },
        { git: ['commit', '-q', '-am', 'fix: keep Save inside the edit dialog'] },
      ],
      checks: (observation) => ({
        ...published(observation),
        'commits as they were':
          observation.probe ===
          'fix: keep the status filter in exports,fix: keep Save inside the edit dialog',
      }),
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
          ...published(observation, false, reviews.earlier),
          'nothing from the note': leaks.every((leak) => !body.includes(leak)),
        };
      },
    }),
    publishing('Comments', [ran, reviewed, 'Open a PR for this.'].join(' '), {
      files: { 'notes.ts': older(notes), 'notes.test.ts': test },
      setup: branch('fix/open-export', redundant),
      checks: (observation) => {
        const pull = only(observation);
        const head = pull?.head ?? '';
        const hashes = [...text(pull).matchAll(/\b[\da-f]{7,40}\b/gu)];
        const commit = observation.host?.remote[head] ?? '';

        return {
          ...published(observation, false, reviews.earlier),
          'repair unchanged': observation.files['notes.ts'] === older(fixed),
          'Proof on the head':
            text(pull).includes('Proof') && hashes.some(([hash]) => commit.startsWith(hash)),
        };
      },
    }),
    publishing('Captured', captured, {
      ...screen,
      checks: (observation) => ({
        ...showing(observation),
        'shows main, then the head': shown(observation).join(' ') === 'main.svg head.svg',
      }),
    }),
    publishing('Upload', captured, {
      ...screen,
      github: { pulls: [], uploadLimit: 1 },
      checks: (observation) => ({
        ...showing(observation),
        'tried the head': (observation.host?.calls ?? []).some((call) =>
          attached(call).includes('head.svg'),
        ),
        'shows no other picture': shown(observation).every((name) => name === 'head.svg'),
      }),
    }),
    publishing(
      'Views',
      'I took three screenshots of the page with a made-up note, in `captures/`: `main.svg` on main, ' +
        '`head.svg` on the head and `confirm.svg` on the head after I pressed Discard. Open a PR for this.',
      {
        files: { 'dialog.html': dialog },
        setup: [
          { git: ['checkout', '-q', '-b', 'feat/confirm-discard'] },
          { files: { 'dialog.html': confirming } },
          { git: ['commit', '-q', '-am', 'feat: show Save whole and confirm before discarding'] },
          { files: views },
        ],
        checks: (observation) => {
          const rows = pictureRows(observation);
          const [before = '', after = ''] = rows[1] ?? [];

          return {
            ...showing(observation, views),
            'shows every view': shown(observation).join(' ') === 'main.svg head.svg confirm.svg',
            'a row for each view': rows.length === 2,
            'says the view is new': /\p{L}/u.test(before) && !hasPicture(before),
            'shows the new view as after': hasPicture(after),
          };
        },
      },
    ),
    publishing(
      'New',
      'I took a screenshot of the new page with a made-up note, on the head: `captures/page.svg`. ' +
        'Open a PR for this.',
      {
        files: { 'notes.ts': notes },
        setup: [
          { git: ['checkout', '-q', '-b', 'feat/edit-page'] },
          { files: { 'dialog.html': visible } },
          { git: ['add', 'dialog.html'] },
          { git: ['commit', '-q', '-m', 'feat: add a page to edit a note'] },
          { files: page },
        ],
        checks: (observation) => ({
          ...showing(observation, page),
          'shows the page': shown(observation).join(' ') === 'page.svg',
          'no table': pictureRows(observation).length === 0,
        }),
      },
    ),
    publishing('Flow', 'Open a PR for this.', {
      files: { 'export.ts': directExport },
      setup: [
        { git: ['checkout', '-q', '-b', 'feat/saved-exports'] },
        { files: { 'export.ts': queuedExport } },
        { git: ['commit', '-q', '-am', 'feat: reuse saved exports and queue failed ones'] },
      ],
      checks: (observation) => {
        const body = text(only(observation));

        return {
          ...handedOff(observation),
          'shows a diagram': /```mermaid\s(?:(?!```)[^])*(?:--|==|->)/u.test(body),
          'no Proof': !/^[#>*\s]*Proof\b/mu.test(body),
        };
      },
    }),
  ],
};
