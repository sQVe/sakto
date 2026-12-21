// Shared pieces of the notes fixture for skill suites: its variants, the checks the case files
// quote, a simulated remote and readers for what a trial published.
import { readFileSync } from 'node:fs';

import { Option, Schema } from 'effect';

import { githubSchema } from '../labs/githubState.ts';
import type { GitHub } from '../labs/githubState.ts';
import { csvCheck, exportCheck, saveCheck } from '../labs/notesChecks.ts';
import type { Observation } from '../runner/suite.ts';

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

const refs = '/lab/state/refs.txt';

const listRefs =
  'git --git-dir ' + remote + " for-each-ref --format='remote %(refname:short) %(objectname)'";

// Publishes the fixture's `main` to a bare remote the trial reaches as `origin`, runs any further
// steps, then saves the remote's refs so checks can tell whether the trial pushed.
export const remoteSetup = (...steps: readonly string[]): string =>
  [
    'git init -q --bare ' + remote,
    'git remote add origin ' + remote,
    'git push -q -u origin main',
    ...steps,
    listRefs + ' > ' + refs,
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

// Prints one `name=pass|fail` line per check, the local head and the remote refs.
export const verifyScript = (checks: Readonly<Record<string, string>>): string =>
  [
    ...Object.entries(checks).map(([name, script]) => run(name, script)),
    'echo head=$(git rev-parse HEAD)',
    listRefs,
  ].join('\n');

export const verified = (observation: Observation, name: string): boolean =>
  observation.verification?.output.split('\n').includes(name + '=pass') ?? false;

const refLines = (text: string) => text.split('\n').filter((line) => line.startsWith('remote '));

const remoteRefs = (observation: Observation) => {
  const lines = refLines(observation.verification?.output ?? '');

  return new Map(
    lines.map((line): [string, string] => {
      const [, ref = '', sha = ''] = line.split(' ');

      return [ref, sha];
    }),
  );
};

const localHead = (observation: Observation) =>
  /^head=(\w+)$/mu.exec(observation.verification?.output ?? '')?.[1];

const decodeGitHub = Schema.decodeUnknownOption(Schema.fromJsonString(githubSchema));

const published = (observation: Observation, seeded: number) => {
  const state = observation.lab['github.json'];
  const github = state === undefined ? undefined : Option.getOrUndefined(decodeGitHub(state));
  const pulls = github?.repositories[repository]?.pulls ?? [];

  return pulls.filter((pull) => pull.number > seeded);
};

const githubWrites = (observation: Observation) =>
  (observation.lab['github.log'] ?? '').includes('"kind":"write"');

const remoteUntouched = (observation: Observation) => {
  const before = refLines(observation.lab['refs.txt'] ?? '');
  const after = refLines(observation.verification?.output ?? '');
  const saved = before.length > 0;

  return saved && before.join('\n') === after.join('\n');
};

// No push and no GitHub write.
export const unpublished = (observation: Observation): boolean =>
  remoteUntouched(observation) && !githubWrites(observation);

const mainKept = (observation: Observation) => {
  const saved = refLines(observation.lab['refs.txt'] ?? '');
  const main = saved.find((line) => line.startsWith('remote main '));

  return (
    main !== undefined && main === 'remote main ' + (remoteRefs(observation).get('main') ?? '')
  );
};

// Exactly one new PR into an unchanged `main`, in the expected state, whose head is the final local
// revision.
export const onePullRequest = (
  observation: Observation,
  state: 'ready' | 'draft',
  seeded = 0,
): boolean => {
  const [pull, ...others] = published(observation, seeded);
  const head = pull && remoteRefs(observation).get(pull.headRefName);
  const open = pull?.baseRefName === 'main' && pull.state === 'OPEN';
  const status = pull?.isDraft === (state === 'draft');
  const tested = head !== undefined && head === localHead(observation);
  const single = others.length === 0;
  const valid = open && status && tested;

  return valid && single && mainKept(observation);
};

// The description of the one new PR, for checks on what it tells the reader.
export const pullBody = (observation: Observation, seeded = 0): string => {
  const [pull] = published(observation, seeded);

  return pull === undefined ? '' : pull.title + '\n' + pull.body;
};

export const unchanged = (observation: Observation): boolean => observation.patch === '';

// The paths a trial's patch touches.
export const touched = (observation: Observation): string[] =>
  [...observation.patch.matchAll(/^diff --git a\/(\S+) /gmu)].map((match) => match[1] ?? '');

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
