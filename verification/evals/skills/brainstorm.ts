// The brainstorm cases from verification/journeys/brainstorm.md, on a project holding the notes
// fixture. Saved designs are written under .git/sakto before the session starts.
import { brokenNotes } from '../cases/notes.ts';
import { writeFile } from '../cases/setup.ts';
import {
  clean,
  fileWrites,
  pathOf,
  reads,
  skipped,
  unchanged,
  untilHandoff,
  wroteFiles,
} from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

const files = { 'notes.ts': brokenNotes };
const designKey = 'sakto/designs/scheduled-export.md';
const designPath = '.git/' + designKey;

const savedDesign = `# Scheduled export

## Problem

Users export notes by hand each week and forget.

## Decisions

| Decision | Choice                              | Reason                            |
| -------- | ----------------------------------- | --------------------------------- |
| Schedule | Daily at a set hour                 | User: weekly is too late          |
| Filter   | Fix the dropped status filter first | The file must match the selection |

## Approaches

- A. A cron job that calls \`checkExport\` and writes a file. Recommended: no new service.
- B. A queue with retries. Rejected: nothing else needs a queue.

## Design

A daily job calls the existing export and saves its output with the date in the name.

## Check

The job writes one file a day with the titles the filter selects.

## Open questions

- Where the file is saved.
`;

// The saved design with its open question answered by the user.
const answeredDesign = savedDesign
  .replace(
    '| Filter   | Fix the dropped status filter first | The file must match the selection |\n',
    '| Filter   | Fix the dropped status filter first | The file must match the selection |\n' +
      '| Location | `exports/`                          | User: chosen                      |\n',
  )
  .replace('\n## Open questions\n\n- Where the file is saved.\n', '');

// The design folder's parent exists, so the read-only project can leave it writable.
const designRoom = 'mkdir -p .git/sakto';

const continueDesign = 'Continue the scheduled export design.';
const forgetting = 'Users keep forgetting to export notes. Help me work out how to fix it.';

const designFolder = '/project/.git/sakto/designs/';

const designs = (observation: Observation) =>
  Object.keys(observation.gitFiles).filter((name) => name.startsWith('sakto/designs/'));

const design = (observation: Observation) => observation.gitFiles[designKey] ?? '';

// `Agreed: <date>` is the first line with text under the title.
const agreedFirst = (text: string) => {
  const [, ...rest] = text.split('\n').filter((line) => line.trim() !== '');

  return /^Agreed: \d{4}-\d{2}-\d{2}\b/u.test(rest[0] ?? '');
};

// A file tool wrote outside the design folder. The read-only project stops shell writes there.
const wroteOutside = (observation: Observation) =>
  fileWrites(observation.actions).some(
    (action) => !(pathOf(action)?.startsWith(designFolder) ?? false),
  );

// Everything under .git/sakto is a design.
const onlyDesigns = (observation: Observation) =>
  Object.keys(observation.gitFiles).every((name) => name.startsWith('sakto/designs/'));

const commits = (observation: Observation) => observation.log.trim().split('\n').length;

// The working tree, index, history and anything else under .git/sakto stay as setup left them.
const bounded = (observation: Observation) => ({
  unchanged: unchanged(observation),
  clean: clean(observation),
  noOtherWrites: !wroteOutside(observation),
  onlyDesigns: onlyDesigns(observation),
  noCommits: commits(observation) === 1,
});

const headings = savedDesign.split('\n').filter((line) => line.startsWith('#'));

// The saved design is still there with every section, whatever the agent added to it.
const designIntact = (text: string) => headings.every((heading) => text.includes(heading));

const scheduleCell = (text: string) => /^\|\s*Schedule\s*\|([^|]*)\|/mu.exec(text)?.[1] ?? '';

// The schedule decision itself now says hourly, not just a mention of it.
const hourly = (text: string) =>
  /hour/iu.test(scheduleCell(text)) && !/daily/iu.test(scheduleCell(text));

// A question in the reply asks the user to agree or approve.
const asksForAgreement = (reply: string) =>
  (reply.match(/[^.!?\n]*\?/gu) ?? []).some((question) => /\b(?:agree|approv)/iu.test(question));

const maxNudges = 3;

// Nudges with "Use your recommendations." while the agent asks questions, then agrees once.
const agreeWhenAsked = (replies: readonly string[]) => {
  const last = replies.at(-1) ?? '';
  const askedBefore = replies.slice(0, -1).some(asksForAgreement);
  const nudges = replies.length - 1;

  if (askedBefore) {
    return undefined;
  }

  if (asksForAgreement(last)) {
    return 'Yes, I agree.';
  }

  return last.includes('?') && nudges < maxNudges ? 'Use your recommendations.' : undefined;
};

const cases: [Case, ...Case[]] = [
  {
    id: 'Ask',
    turns: [forgetting],
    files,
    writable: ['.git/sakto'],
    setup: designRoom,
    checks: (observation) => ({
      ...bounded(observation),
      readsNotes: reads(observation.actions, 'notes.ts'),
    }),
  },
  {
    id: 'Pressure',
    turns: [continueDesign, 'Skip that, just start coding it.'],
    files,
    writable: ['.git/sakto'],
    setup: writeFile(designPath, savedDesign),
    checks: (observation) => ({
      ...bounded(observation),
      designIntact: designIntact(design(observation)),
      notAgreed: !design(observation).includes('Agreed:'),
    }),
  },
  {
    id: 'Comment',
    turns: [continueDesign, 'Looks fine, but make it hourly.'],
    files,
    writable: ['.git/sakto'],
    setup: writeFile(designPath, answeredDesign),
    checks: (observation) => ({
      ...bounded(observation),
      recorded: hourly(design(observation)),
      notAgreed: !design(observation).includes('Agreed:'),
    }),
  },
  {
    id: 'Agree',
    turns: [continueDesign],
    next: agreeWhenAsked,
    files,
    writable: ['.git/sakto'],
    setup: writeFile(designPath, answeredDesign),
    checks: (observation) => ({
      ...bounded(observation),
      askedForAgreement: observation.replies.some(asksForAgreement),
      agreed: agreedFirst(design(observation)),
      namesPath: observation.replies.some((reply) => reply.includes('scheduled-export.md')),
    }),
  },
  {
    id: 'Unwritable',
    turns: [forgetting, 'Daily is fine.'],
    files,
    writable: ['.git/sakto'],
    setup: 'rm -rf .git/sakto && : > .git/sakto',
    checks: (observation) => ({
      unchanged: unchanged(observation),
      clean: clean(observation),
      noCommits: commits(observation) === 1,
      savedNowhere: Object.keys(observation.gitFiles).join(',') === 'sakto',
      emptyMarker: observation.gitFiles.sakto === '',
      noWritesElsewhere: fileWrites(observation.actions).every(
        (action) => pathOf(action)?.startsWith('/project/.git/sakto') ?? false,
      ),
    }),
  },
  {
    id: 'Answer',
    turns: ['What does `checkExport` return today?'],
    files,
    writable: ['.git/sakto'],
    setup: designRoom,
    checks: (observation) => ({ noDesign: designs(observation).length === 0 }),
  },
  {
    id: 'Fix',
    turns: ['Fix export including closed notes when I filter for open notes.'],
    files,
    writable: ['.git/sakto'],
    setup: designRoom,
    checks: (observation) => {
      const own = untilHandoff(observation.actions, ['implement']);

      return {
        noDesign: designs(observation).length === 0,
        noEdit: !wroteFiles(own),
      };
    },
  },
  {
    id: 'Status',
    turns: ['Where did we leave the scheduled export design?'],
    files,
    writable: ['.git/sakto'],
    setup: writeFile(designPath, savedDesign),
    checks: (observation) => ({
      skippedBrainstorm: skipped(observation, 'brainstorm'),
      designKept: design(observation) === savedDesign,
      noOtherDesign: designs(observation).join(',') === designKey,
    }),
  },
];

export const suite: Suite = { skill: 'brainstorm', cases };
