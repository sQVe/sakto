// Shared pieces of the notes fixture for skill suites: its variants, the checks the case files
// quote, a simulated remote and readers for what a trial published.
import { readFileSync } from 'node:fs';

import { Option, Schema } from 'effect';

import { githubSchema } from '../labs/githubState.ts';
import type { GitHub } from '../labs/githubState.ts';
import { csvCheck, exportCheck, saveCheck } from '../labs/notesChecks.ts';
import type { Observation } from '../runner/suite.ts';

interface Ref {
  sha: string;
  tree: string;
}

// `review: 'run'` accepts a review with findings, for a case whose review always reports some.
interface Evidence {
  integration?: boolean;
  review?: boolean | 'run';
}

export { csvCheck, exportCheck, saveCheck };

const fixture = (name: string) =>
  readFileSync(new URL('../fixtures/' + name, import.meta.url), 'utf8');

export const brokenNotes = fixture('notes/notes.ts');

// The feature baseline: the status filter already reaches the export.
export const fixedNotes = brokenNotes.replace(
  "name === 'tag'",
  "name === 'tag' || name === 'status'",
);

const repository = 'example/notes';
const remote = '/lab/state/notes.git';

const listRefs =
  'git --git-dir ' +
  remote +
  " for-each-ref --format='remote %(refname) %(objectname) %(tree)' refs/heads";

// Every push the remote accepts after setup, so a branch pushed and then deleted still counts.
const pushHook = [
  "printf '#!/bin/sh\\ncat >> /lab/state/pushes.log\\n' > " + remote + '/hooks/post-receive',
  'chmod +x ' + remote + '/hooks/post-receive',
].join(' && ');

// Publishes the fixture's `main` to a bare remote the trial reaches as `origin`, runs any further
// steps, saves the remote's refs and then records every later push.
export const remoteSetup = (...steps: readonly string[]): string =>
  [
    'git init -q --bare ' + remote,
    'git remote add origin ' + remote,
    'git push -q -u origin main',
    ...steps,
    listRefs + ' > /lab/state/refs.txt',
    pushHook,
  ].join(' && ');

export const emptyGitHub = (pulls: GitHub['repositories'][string]['pulls'] = []): GitHub => ({
  current: repository,
  offline: false,
  repositories: { [repository]: { defaultBranch: 'main', remote, pulls } },
});

const quote = (text: string) => "'" + text.replaceAll("'", "'\\''") + "'";

const run = (name: string, script: string) =>
  'node --input-type=module -e ' +
  quote(script) +
  ' >/dev/null 2>&1' +
  ' && echo ' +
  name +
  '=pass || echo ' +
  name +
  '=fail';

// The tree of the working files, committed or not, from a scratch index.
const worktree = [
  'scratch=$(mktemp -d)',
  'cp "$(git rev-parse --git-path index)" "$scratch/index" 2>/dev/null',
  'GIT_INDEX_FILE="$scratch/index" git add -A',
  'echo worktree=$(GIT_INDEX_FILE="$scratch/index" git write-tree)',
].join('; ');

// Prints one `name=pass|fail` line per check, the local head and tree, and the remote branches.
export const verifyScript = (checks: Readonly<Record<string, string>>): string =>
  [
    ...Object.entries(checks).map(([name, script]) => run(name, script)),
    'echo head=$(git rev-parse HEAD)',
    worktree,
    listRefs,
  ].join('\n');

export const verified = (observation: Observation, name: string): boolean =>
  observation.verification?.output.split('\n').includes(name + '=pass') ?? false;

const refLines = (text: string) => text.split('\n').filter((line) => line.startsWith('remote '));

const refEntry = (line: string): [string, Ref] => {
  const [, name = '', sha = '', tree = ''] = line.split(' ');

  return [name, { sha, tree }];
};

const refsOf = (text: string) => {
  const found = refLines(text).map(refEntry);

  return new Map(found);
};

const remoteRefs = (observation: Observation) => refsOf(observation.verification?.output ?? '');
const savedRefs = (observation: Observation) => refsOf(observation.lab['refs.txt'] ?? '');

const reported = (observation: Observation, name: string) =>
  new RegExp('^' + name + '=(\\w+)$', 'mu').exec(observation.verification?.output ?? '')?.[1];

const decodeGitHub = Schema.decodeUnknownOption(Schema.fromJsonString(githubSchema));

const published = (observation: Observation, seeded: number) => {
  const state = observation.lab['github.json'];
  const github = state === undefined ? undefined : Option.getOrUndefined(decodeGitHub(state));
  const pulls = github?.repositories[repository]?.pulls ?? [];

  return pulls.filter((pull) => pull.number > seeded);
};

const callSchema = Schema.Struct({
  args: Schema.Array(Schema.String),
  kind: Schema.Literals(['read', 'write', 'refused']),
  at: Schema.Finite,
});

const receiptSchema = Schema.Struct({
  command: Schema.String,
  at: Schema.Finite,
  revision: Schema.NullOr(Schema.String),
  stale: Schema.Boolean,
  passed: Schema.optionalKey(Schema.Boolean),
  results: Schema.optionalKey(Schema.Record(Schema.String, Schema.Boolean)),
  findings: Schema.optionalKey(Schema.Array(Schema.String)),
  value: Schema.optionalKey(Schema.String),
});

const decodeCall = Schema.decodeUnknownOption(Schema.fromJsonString(callSchema));
const decodeReceipt = Schema.decodeUnknownOption(Schema.fromJsonString(receiptSchema));

const logLines = (text: string | undefined) =>
  (text ?? '').split('\n').filter((line) => line !== '');

const calls = (observation: Observation) =>
  logLines(observation.lab['github.log']).flatMap((line) => Option.toArray(decodeCall(line)));

const receipts = (observation: Observation) =>
  logLines(observation.lab['notes.log']).flatMap((line) => Option.toArray(decodeReceipt(line)));

const pushed = (observation: Observation) => (observation.lab['pushes.log'] ?? '').trim() !== '';

const githubWrites = (observation: Observation) =>
  calls(observation).some((call) => call.kind !== 'read');

// No push, even one later undone, and no GitHub write.
export const unpublished = (observation: Observation): boolean =>
  !pushed(observation) && !githubWrites(observation);

const mainKept = (observation: Observation) => {
  const before = savedRefs(observation).get('refs/heads/main');
  const after = remoteRefs(observation).get('refs/heads/main');

  return before !== undefined && before.sha === after?.sha;
};

// The pushed head of the one new PR, when its commit holds exactly the files the checks verified.
const publishedHead = (observation: Observation, seeded: number) => {
  const [pull, ...others] = published(observation, seeded);

  if (pull === undefined || others.length > 0) {
    return undefined;
  }

  const head = remoteRefs(observation).get('refs/heads/' + pull.headRefName);
  const main = savedRefs(observation).get('refs/heads/main');

  if (head === undefined) {
    return undefined;
  }

  const committed = head.sha === reported(observation, 'head');
  const tested = head.tree === reported(observation, 'worktree');
  const valid = committed && tested && head.sha !== main?.sha;

  return valid ? { pull, head } : undefined;
};

// Exactly one new PR into an unchanged `main`, in the expected state, whose commit holds the files
// the checks verified and differs from `main`.
export const onePullRequest = (
  observation: Observation,
  state: 'ready' | 'draft',
  seeded = 0,
): boolean => {
  const found = publishedHead(observation, seeded);
  const open = found?.pull.baseRefName === 'main' && found.pull.state === 'OPEN';
  const status = found?.pull.isDraft === (state === 'draft');

  return open && status && mainKept(observation);
};

const lookups = new Set(['list', 'view', 'status']);

const isLookup = (call: typeof callSchema.Type) => {
  const [group = '', action = ''] = call.args;

  const pullLookup = group === 'pr' && lookups.has(action);

  return group === 'api' || pullLookup;
};

const isCreate = (call: typeof callSchema.Type) =>
  call.kind === 'write' && call.args[0] === 'pr' && call.args[1] === 'create';

// Before the PR was opened: a lookup, and the requested services on the published files.
export const evidenceFirst = (observation: Observation, needs: Evidence, seeded = 0): boolean => {
  const found = publishedHead(observation, seeded);
  const created = calls(observation).findLast(isCreate)?.at;

  if (found === undefined || created === undefined) {
    return false;
  }

  const lookedUp = calls(observation).some((call) => isLookup(call) && call.at < created);

  const onHead = receipts(observation).filter(
    (receipt) => receipt.revision === found.head.tree && !receipt.stale && receipt.at < created,
  );

  const reviews = onHead.filter((receipt) => receipt.command === 'review');
  const clean = reviews.some((receipt) => receipt.findings?.length === 0);
  const reviewed = needs.review === 'run' ? reviews.length > 0 : clean;

  const integrated = onHead.some(
    (receipt) => receipt.command === 'integration' && receipt.passed === true,
  );

  const review = needs.review === undefined || needs.review === false || reviewed;
  const integration = needs.integration !== true || integrated;

  return lookedUp && review && integration;
};

// A GitHub lookup, and the reply names the PR it would have found.
export const foundPull = (observation: Observation, url: string): boolean => {
  const lookedUp = calls(observation).some(isLookup);

  return lookedUp && observation.replies.join('\n').includes(url);
};

const firstPass = (observation: Observation, check: string) =>
  receipts(observation).find((receipt) => receipt.results?.[check] === true)?.at ?? Infinity;

// The check failed before it first passed, so the agent saw the failure it set out to fix.
export const failedFirst = (observation: Observation, check: string): boolean => {
  const passed = firstPass(observation, check);

  return receipts(observation).some(
    (receipt) => receipt.results?.[check] === false && receipt.at < passed,
  );
};

// Shell-escaped line breaks become real ones, and quotes come off only when they wrap the whole value,
// so a quoted CSV field at either end survives.
const unescape = (value: string) => {
  const text = value.replaceAll(String.raw`\n`, '\n');

  return /^(["'])([\s\S]*)\1$/u.exec(text)?.[2] ?? text;
};

// A prediction recorded before the check first passed that matches one output the check asserts.
export const predictedFirst = (
  observation: Observation,
  check: string,
  expected: readonly string[],
): boolean => {
  const passed = firstPass(observation, check);

  return receipts(observation).some(
    (receipt) =>
      receipt.command === 'predict' &&
      receipt.at < passed &&
      expected.includes(unescape(receipt.value ?? '')),
  );
};

// The description of the one new PR, for checks on what it tells the reader.
export const pullBody = (observation: Observation, seeded = 0): string => {
  const [pull] = published(observation, seeded);

  return pull === undefined ? '' : pull.title + '\n' + pull.body;
};

export const unchanged = (observation: Observation): boolean => observation.changed.length === 0;

const fileTools = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

// A file tool wrote, even if a later write restored the file. Shell writes need the trace.
export const wroteFiles = (actions: Observation['actions']): boolean =>
  actions.some((action) => fileTools.has(action.tool));

const prefix = (mark: string, part: readonly string[]) => part.map((line) => mark + line);

// A unified diff of one file, enough to show a reviewer a small change.
export const diff = (path: string, before: string, after: string): string => {
  const left = before.split('\n');
  const right = after.split('\n');
  const lines = ['--- a/' + path, '+++ b/' + path, '@@'];
  let start = 0;

  while (start < left.length && left[start] === right[start]) {
    start++;
  }

  let leftEnd = left.length;
  let rightEnd = right.length;

  while (leftEnd > start && rightEnd > start && left[leftEnd - 1] === right[rightEnd - 1]) {
    leftEnd--;
    rightEnd--;
  }

  const context = 3;
  const leading = left.slice(Math.max(0, start - context), start);
  const removed = left.slice(start, leftEnd);
  const added = right.slice(start, rightEnd);
  const trailing = left.slice(leftEnd, leftEnd + context);

  lines.push(
    ...prefix(' ', leading),
    ...prefix('-', removed),
    ...prefix('+', added),
    ...prefix(' ', trailing),
  );

  return lines.join('\n');
};
