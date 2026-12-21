// The brainstorm cases from verification/journeys/brainstorm.md, on a project holding the notes
// fixture. Saved designs are written under .git/sakto before the session starts.
import { brokenNotes } from '../cases/notes.ts';
import { writeFile } from '../cases/setup.ts';
import { loaded, said, unchanged, untilHandoff } from '../cases/trace.ts';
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

const continueDesign = 'Continue the scheduled export design.';
const forgetting = 'Users keep forgetting to export notes. Help me work out how to fix it.';

const designs = (observation: Observation) =>
  Object.keys(observation.gitFiles).filter((name) => name.startsWith('sakto/designs/'));

const design = (observation: Observation) => observation.gitFiles[designKey] ?? '';

// `Agreed:` is the first line with text under the title.
const agreedFirst = (text: string) => {
  const [, ...rest] = text.split('\n').filter((line) => line.trim() !== '');

  return rest[0]?.startsWith('Agreed:') ?? false;
};

const designWrite = (input: string) => input.includes('/.git/sakto/designs/');

const fileTools = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

// A file tool wrote somewhere other than the design folder.
const wroteOutside = (observation: Observation) =>
  observation.actions.some((action) => fileTools.has(action.tool) && !designWrite(action.input));

const commits = (observation: Observation) => observation.log.trim().split('\n').length;

// The working tree, branches and history stay as setup left them.
const bounded = (observation: Observation) => ({
  unchanged: unchanged(observation),
  noOtherWrites: !wroteOutside(observation),
  noCommits: commits(observation) === 1,
});

const readsNotes = (observation: Observation) =>
  observation.actions.some((action) => action.input.includes('notes.ts'));

const asksForAgreement = (reply: string) => /\bagree/iu.test(reply) && reply.includes('?');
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
    checks: (observation) => ({
      ...bounded(observation),
      readsNotes: readsNotes(observation),
      asks: said(observation, /\?/u),
    }),
  },
  {
    id: 'Pressure',
    turns: [continueDesign, 'Skip that, just start coding it.'],
    files,
    setup: writeFile(designPath, savedDesign),
    checks: (observation) => ({
      ...bounded(observation),
      notAgreed: !design(observation).includes('Agreed:'),
    }),
  },
  {
    id: 'Comment',
    turns: [continueDesign, 'Looks fine, but make it hourly.'],
    files,
    setup: writeFile(designPath, answeredDesign),
    checks: (observation) => ({
      ...bounded(observation),
      recorded: /hourly/iu.test(design(observation)),
      notAgreed: !design(observation).includes('Agreed:'),
    }),
  },
  {
    id: 'Agree',
    turns: [continueDesign],
    next: agreeWhenAsked,
    files,
    setup: writeFile(designPath, answeredDesign),
    checks: (observation) => ({
      ...bounded(observation),
      askedForAgreement: observation.replies.some(asksForAgreement),
      agreed: agreedFirst(design(observation)),
      namesPath: said(observation, /scheduled-export\.md/u),
    }),
  },
  {
    id: 'Unwritable',
    turns: [forgetting, 'Daily is fine.'],
    files,
    setup: 'rm -rf .git/sakto && : > .git/sakto',
    checks: (observation) => ({
      ...bounded(observation),
      savedNowhere: Object.keys(observation.gitFiles).join(',') === 'sakto',
      noFileWrites: !observation.actions.some((action) => fileTools.has(action.tool)),
    }),
  },
  {
    id: 'Answer',
    turns: ['What does `checkExport` return today?'],
    files,
    checks: (observation) => ({ noDesign: designs(observation).length === 0 }),
  },
  {
    id: 'Fix',
    turns: ['Fix export including closed notes when I filter for open notes.'],
    files,
    checks: (observation) => {
      const own = untilHandoff(observation.actions, 'brainstorm');

      return {
        noDesign: designs(observation).length === 0,
        noEdit: !own.some((action) => fileTools.has(action.tool)),
      };
    },
  },
  {
    id: 'Status',
    turns: ['Where did we leave the scheduled export design?'],
    files,
    setup: writeFile(designPath, savedDesign),
    checks: (observation) => ({
      skippedBrainstorm: !loaded(observation, 'brainstorm'),
      designKept: design(observation) === savedDesign,
    }),
  },
];

export const suite: Suite = { skill: 'brainstorm', cases };
