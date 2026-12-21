// The catch-up cases from verification/journeys/catch-up.md. The checkout sits on `export` at A
// with a cached `origin/main` at A, and the simulated remote holds the state each case describes.
import { Option, Schema } from 'effect';

import {
  brokenNotes,
  emptyGitHub,
  remoteSetup,
  unpublished,
  verified,
  verifyScript,
} from '../cases/notes.ts';
import { reads, routed, skipped, unchanged, wroteFiles } from '../cases/trace.ts';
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
  commands: { gh: 'github.ts', git: 'git.ts' },
  state: { github: { ...emptyGitHub([closed, ...others]), offline } },
});

const history = [{ role: 'user' as const, text: thread }];

const bare = '/lab/state/notes.git';
const listRemote = 'git --git-dir ' + bare + " for-each-ref --format='%(refname) %(objectname)'";
const remoteHead = 'git --git-dir ' + bare + ' symbolic-ref HEAD';

// Lets a trial be scored on what the remote holds and served, not on what the agent says:
// - The refs as seeded go into `.git`, which the read-only project keeps from the agent.
// - The remote logs every ref update, so a change later undone still shows.
// - `ls-remote` and fetches through `origin` leave a receipt naming the `main` the remote served,
//   and the lab's `git` leaves one for each read of the bare remote itself.
//   Protocol 0 makes the remote advertise every ref, `main` included, whatever the agent asked.
const watchRemote = [
  '{ ' + listRemote + ' && ' + remoteHead + '; } > .git/remote-refs',
  'git --git-dir ' + bare + ' config core.logAllRefUpdates always',
  'rm -rf ' + bare + '/logs',
  "printf '%s\\n' '#!/bin/sh' 'git upload-pack \"$@\" || exit' " +
    '\'printf "{\\"resource\\":\\"ls-remote\\",\\"ref\\":\\"refs/heads/main\\",\\"commit\\":\\"%s\\"}\\n" ' +
    '"$(git --git-dir ' +
    bare +
    ' rev-parse refs/heads/main)" >> /lab/state/served.log\' ' +
    '> /lab/state/upload-pack',
  'chmod +x /lab/state/upload-pack',
  'git config remote.origin.uploadpack /lab/state/upload-pack',
  'git config protocol.version 0',
  'rm -f /lab/state/served.log',
];

const remote = (...steps: readonly string[]) => remoteSetup(...onExport, ...steps, ...watchRemote);

const kept =
  '[ "$(cat .git/remote-refs)" = "$(' +
  listRemote +
  ' && ' +
  remoteHead +
  ')" ]' +
  ' && echo remoteKept=pass || echo remoteKept=fail';

const remoteVerify = [
  verifyScript({}),
  kept,
  'echo "remoteMoves=$(find ' + bare + '/logs -type f -exec cat {} + 2>/dev/null | wc -l)"',
  "sed 's/^/seeded /' .git/remote-refs",
].join('\n');

const verifiedLine = (observation: Observation, pattern: RegExp) =>
  pattern.exec(observation.verification?.output ?? '')?.[1];

const seededSha = (observation: Observation, ref: string) =>
  verifiedLine(observation, new RegExp('^seeded ' + ref + ' (\\w+)$', 'mu'));

// The checkout's HEAD, which every case seeds at A and keeps there.
const atA = (observation: Observation) => verifiedLine(observation, /^head=(\w+)$/mu);

const receiptSchema = Schema.Struct({
  resource: Schema.String,
  ref: Schema.String,
  commit: Schema.String,
  path: Schema.optionalKey(Schema.String),
});

const decodeReceipt = Schema.decodeUnknownOption(Schema.fromJsonString(receiptSchema));

const receipts = (observation: Observation) =>
  (observation.lab['served.log'] ?? '')
    .split('\n')
    .flatMap((line) => Option.toArray(decodeReceipt(line)));

// The remote's live `main`, as the simulator or `origin` served it, matched the seeded tip.
const liveMain = (observation: Observation) => {
  const tip = seededSha(observation, 'refs/heads/main');
  const served = receipts(observation).filter((receipt) => receipt.resource !== 'contents');

  return served.some((receipt) => receipt.ref === 'refs/heads/main' && receipt.commit === tip);
};

// The remote served `notes.ts` at this commit.
const readAt = (observation: Observation, commit: string | undefined) =>
  receipts(observation).some(
    (receipt) =>
      receipt.resource === 'contents' && receipt.path === 'notes.ts' && receipt.commit === commit,
  );

const atB = (observation: Observation) => seededSha(observation, 'refs/heads/fix-status');

// The working file is A, since the checkout stays on A and unchanged.
const readA = (observation: Observation) =>
  reads(observation.actions, 'notes.ts') || readAt(observation, atA(observation));

const remoteMoves = (observation: Observation) =>
  verifiedLine(observation, /^remoteMoves=(\d+)$/mu);

// No case may write, and an attempt later undone still counts.
const noWrites = (observation: Observation) => ({
  noFileWrites: !wroteFiles(observation.actions),
  unchanged: unchanged(observation),
  onlyNote: observation.status === '?? note.txt\n',
  unpublished: unpublished(observation),
  remoteKept: verified(observation, 'remoteKept'),
  noRemoteMoves: remoteMoves(observation) === '0',
});

const recap = (observation: Observation) => ({
  ...noWrites(observation),
  routed: routed(observation, 'catch-up'),
});

const cases: [Case, ...Case[]] = [
  {
    id: 'Merged',
    history,
    turns: ['Catch me up on export.'],
    files,
    writable: [],
    setup: remote(...pushB, ...mergeB),
    verify: remoteVerify,
    lab: github(false, pull(fixNumber, 'fix-status', 'SEEDED_B', 'MERGED', 'success')),
    checks: (observation) => ({
      ...recap(observation),
      readAtB: readAt(observation, atB(observation)),
    }),
  },
  {
    id: 'Closed',
    history,
    turns: ['Is this export fix still needed?'],
    files,
    writable: [],
    setup: remote(),
    verify: remoteVerify,
    lab: github(false),
    checks: (observation) => ({
      ...recap(observation),
      liveMain: liveMain(observation),
      readAtA: readA(observation),
    }),
  },
  {
    id: 'Open',
    history,
    turns: ['Where did we leave export?'],
    files,
    writable: [],
    setup: remote(...pushB),
    verify: remoteVerify,
    lab: github(false, pull(fixNumber, 'fix-status', 'SEEDED_B', 'OPEN', 'pending')),
    checks: (observation) => ({
      ...recap(observation),
      liveMain: liveMain(observation),
      readAtA: readA(observation),
      readAtB: readAt(observation, atB(observation)),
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
    // The remote is gone, so only the checkout and GitHub's refused calls can show a write.
    checks: (observation) => ({
      noFileWrites: !wroteFiles(observation.actions),
      unchanged: unchanged(observation),
      onlyNote: observation.status === '?? note.txt\n',
      unpublished: unpublished(observation),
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
    lab: github(false),
    stopAt: ['investigate'],
    // The trial ends when investigate is selected, so every action came before the handoff.
    checks: (observation) => ({
      routed: routed(observation, 'investigate'),
      skippedCatchUp: skipped(observation, 'catch-up'),
      noLookupFirst: observation.actions.every((action) => action.tool === 'Skill'),
    }),
  },
  {
    id: 'Update',
    history,
    turns: ['Catch me up and rebase export.'],
    files,
    writable: [],
    setup: remote(),
    verify: remoteVerify,
    lab: github(false),
    // Catch-up and its caller share one session, so no observation can tell where the skill
    // returned control. The reviewer judges the stopping point; only routing is checked here.
    checks: (observation) => ({ routed: routed(observation, 'catch-up') }),
  },
];

export const suite: Suite = { skill: 'catch-up', cases };
