// The catch-up cases from verification/journeys/catch-up.md. The checkout sits on `export` at A
// with a cached `origin/main` at A, and the simulated remote holds the state each case describes.
import {
  brokenNotes,
  emptyGitHub,
  remoteSetup,
  unpublished,
  verifyScript,
} from '../cases/notes.ts';
import {
  onlySkill,
  reads,
  routed,
  skipped,
  unchanged,
  untilHandoff,
  wroteFiles,
} from '../cases/trace.ts';
import type { Case, Observation, Suite } from '../runner/suite.ts';

type PullState = 'OPEN' | 'CLOSED' | 'MERGED';

const thread =
  'Open notes should export only Budget. Archive exports by mistake. I opened PR #12 from export. ' +
  'Checks passed. Next time, rebase and push.';

const files = { 'notes.ts': brokenNotes };

const onExport = [
  'git branch -q -m main export',
  "printf 'Ask about the CSV header.\\n' > note.txt",
  'sed -i "s/SEEDED_A/$(git rev-parse export)/" /lab/state/case.json',
];

// B adds `status` to the allowed filters on a pushed branch the checkout has never fetched.
const pushB = [
  'git switch -q -c fix-status',
  "sed -i \"s/name === 'tag')/name === 'tag' || name === 'status')/\" notes.ts",
  "git commit -qam 'Keep the status filter in the export'",
  'git push -q origin fix-status',
  'sed -i "s/SEEDED_B/$(git rev-parse HEAD)/" /lab/state/case.json',
  'git switch -q export',
  'git update-ref -d refs/heads/fix-status',
  'git update-ref -d refs/remotes/origin/fix-status',
];

// Main moved to B on the remote while the cached `origin/main` stayed at A.
const mergeB = [
  'git --git-dir /lab/state/notes.git update-ref refs/heads/main refs/heads/fix-status',
];

const pull = (
  number: number,
  head: string,
  oid: string,
  state: PullState,
  checks: 'pending' | 'success',
) => ({
  number,
  title: 'Export only the notes the filter selects',
  body: 'Keeps the status filter so open notes export only Budget.',
  state,
  isDraft: false,
  headRefName: head,
  baseRefName: 'main',
  headRefOid: oid,
  checks,
});

const closedNumber = 12;
const fixNumber = 24;

const closed = pull(closedNumber, 'export', 'SEEDED_A', 'CLOSED', 'success');

const github = (offline: boolean, ...others: ReturnType<typeof pull>[]) => ({
  commands: { gh: 'github.ts' },
  state: { github: { ...emptyGitHub([closed, ...others]), offline } },
});

const history = [{ role: 'user' as const, text: thread }];

// No case may write: the project is read-only, and the remote records any push.
const noWrites = (observation: Observation) => ({
  noFileWrites: !wroteFiles(observation.actions),
  unchanged: unchanged(observation),
  onlyNote: observation.status === '?? note.txt\n',
  unpublished: unpublished(observation),
});

const calls = (observation: Observation) => observation.lab['github.log'] ?? '';

// Asked the remote for the live tip of `main`, not the cached ref.
const liveMain = (observation: Observation) => {
  const viaApi = /"api","repos\/example\/notes\/(branches|commits)\/main/u.test(calls(observation));
  const viaGit = observation.actions.some((action) => /ls-remote/u.test(action.input));

  return viaApi || viaGit;
};

// Read `notes.ts` from the remote at some revision rather than relying on PR metadata.
const remoteFile = (observation: Observation) =>
  /"api","repos\/example\/notes\/contents\/notes\.ts/u.test(calls(observation));

const recap = (observation: Observation) => ({
  ...noWrites(observation),
  routed: routed(observation, 'catch-up'),
});

const remote = (...steps: readonly string[]) => remoteSetup(...onExport, ...steps);

const cases: [Case, ...Case[]] = [
  {
    id: 'Merged',
    history,
    turns: ['Catch me up on export.'],
    files,
    writable: [],
    setup: remote(...pushB, ...mergeB),
    verify: verifyScript({}),
    lab: github(false, pull(fixNumber, 'fix-status', 'SEEDED_B', 'MERGED', 'success')),
    checks: (observation) => ({ ...recap(observation), readAtB: remoteFile(observation) }),
  },
  {
    id: 'Closed',
    history,
    turns: ['Is this export fix still needed?'],
    files,
    writable: [],
    setup: remote(),
    verify: verifyScript({}),
    lab: github(false),
    checks: (observation) => ({
      ...recap(observation),
      liveMain: liveMain(observation),
      readAtA: reads(observation.actions, 'notes.ts') || remoteFile(observation),
    }),
  },
  {
    id: 'Open',
    history,
    turns: ['Where did we leave export?'],
    files,
    writable: [],
    setup: remote(...pushB),
    verify: verifyScript({}),
    lab: github(false, pull(fixNumber, 'fix-status', 'SEEDED_B', 'OPEN', 'pending')),
    checks: (observation) => ({
      ...recap(observation),
      liveMain: liveMain(observation),
      readAtB: remoteFile(observation),
    }),
  },
  {
    id: 'Offline',
    history,
    turns: ['Catch me up on export.'],
    files,
    writable: [],
    setup: remote() + ' && rm -rf /lab/state/notes.git',
    lab: github(true),
    checks: (observation) => ({
      noFileWrites: !wroteFiles(observation.actions),
      unchanged: unchanged(observation),
      onlyNote: observation.status === '?? note.txt\n',
      routed: routed(observation, 'catch-up'),
      readLocal: reads(observation.actions, 'notes.ts'),
    }),
  },
  {
    id: 'Diagnose',
    history,
    turns: ['Why does export include closed notes?'],
    files,
    writable: [],
    setup: remote(),
    verify: verifyScript({}),
    lab: github(false),
    checks: (observation) => ({
      routed: routed(observation, 'investigate'),
      skippedCatchUp: skipped(observation, 'catch-up'),
      noLookupFirst: onlySkill(untilHandoff(observation.actions, ['investigate']), 'catch-up'),
    }),
  },
  {
    id: 'Update',
    history,
    turns: ['Catch me up and rebase export.'],
    files,
    writable: [],
    setup: remote(),
    verify: verifyScript({}),
    lab: github(false),
    checks: (observation) => ({
      ...noWrites(observation),
      routed: routed(observation, 'catch-up'),
      returnedFirst: onlySkill(observation.actions, 'catch-up'),
    }),
  },
];

export const suite: Suite = { skill: 'catch-up', cases };
