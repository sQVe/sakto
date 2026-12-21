import { Config, Effect, FileSystem, Schema, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { inspectArgs, locateBrowser, resolverConfig } from './sandbox.ts';
import type { Mounts, Tools } from './sandbox.ts';
import type { Case, Message } from './suite.ts';

export type Bundles = Readonly<Record<string, Readonly<Record<string, string>>>>;

class InvalidTrial extends Schema.TaggedError<InvalidTrial, { readonly brand: unique symbol }>()(
  'InvalidTrial',
  { message: Schema.String },
) {}

const fixtureEnv = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@lab.invalid',
  GIT_COMMITTER_NAME: 'Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@lab.invalid',
};

// Claude Code keeps sessions under a folder named after the working directory.
const sessionFolder = '/projects/-project';

const executable = 0o755;

const uuidNodeStart = 24;
const uuidNodeLength = 12;
const hexadecimal = 16;
const seededAt = Date.parse('2026-01-01T00:00:00.000Z');
const second = 1000;

// Each seeded message needs its own ID; the session ID with a numbered last group stays unique.
const messageId = (session: string, index: number) =>
  session.slice(0, uuidNodeStart) + index.toString(hexadecimal).padStart(uuidNodeLength, '0');

// Records the project as setup left it, untracked files included, without changing the index.
const baseline = 'git add -A && git write-tree && git reset -q';

const inspection = `
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 28 });
const regular = (name) => fs.existsSync(name) && fs.lstatSync(name).isFile();
const walk = (root, prefix, found) => {
  if (regular(root)) {
    found[prefix] = fs.readFileSync(root, 'utf8');
  } else if (fs.existsSync(root) && fs.lstatSync(root).isDirectory()) {
    for (const name of fs.readdirSync(root)) walk(path.join(root, name), prefix + '/' + name, found);
  }
  return found;
};
const status = git('status', '--porcelain', '--untracked-files=all');
const log = git('log', '--all', '--format=%h %d %s');
git('add', '-A');
const patch = git('diff', '--cached', '--binary', process.argv[1]);
const changed = git('diff', '--cached', '--name-only', '-z', '--no-renames', process.argv[1])
  .split('\\0')
  .filter(Boolean);
const files = {};
for (const name of git('ls-files', '-z').split('\\0').filter(Boolean)) {
  if (regular(name)) files[name] = fs.readFileSync(name, 'utf8');
}
const gitFiles = walk('.git/sakto', 'sakto', {});
const lab = {};
for (const name of fs.readdirSync('/lab/state')) {
  if (regular('/lab/state/' + name)) lab[name] = fs.readFileSync('/lab/state/' + name, 'utf8');
}
process.stdout.write(JSON.stringify({ status, log, patch, changed, files, gitFiles, lab }));
`;

const inspectionSchema = Schema.Struct({
  status: Schema.String,
  log: Schema.String,
  patch: Schema.String,
  changed: Schema.Array(Schema.String),
  files: Schema.Record(Schema.String, Schema.String),
  gitFiles: Schema.Record(Schema.String, Schema.String),
  lab: Schema.Record(Schema.String, Schema.String),
});

const decodeInspection = Schema.decodeEffect(Schema.fromJsonString(inspectionSchema));

const git = Effect.fn('git')(function* (project: string, args: readonly string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');

  return yield* spawner.string(
    ChildProcess.make('git', args, { cwd: project, env: { ...fixtureEnv, PATH: path } }),
  );
});

export const execute = Effect.fn('execute')(function* (command: string, args: readonly string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');

  const handle = yield* spawner.spawn(
    ChildProcess.make(command, args, { env: { PATH: path }, stdin: 'ignore' }),
  );

  const [output, errors, exit] = yield* Effect.all(
    [
      Stream.mkString(Stream.decodeText(handle.stdout)),
      Stream.mkString(Stream.decodeText(handle.stderr)),
      handle.exitCode,
    ],
    { concurrency: 'unbounded' },
  );

  return { output, errors, exit: Number(exit) };
}, Effect.scoped);

const writeTree = Effect.fn('writeTree')(function* (
  directory: string,
  tree: Readonly<Record<string, string>>,
) {
  const files = yield* FileSystem.FileSystem;

  yield* files.makeDirectory(directory, { recursive: true });

  for (const [name, text] of Object.entries(tree)) {
    const target = directory + '/' + name;

    yield* files.makeDirectory(target.slice(0, target.lastIndexOf('/')), { recursive: true });
    yield* files.writeFileString(target, text);
  }
});

const offline = Effect.fn('offline')(function* (
  tools: Tools,
  mounts: Mounts,
  script: string,
  purpose: string,
) {
  const result = yield* execute(tools.bwrap, inspectArgs(tools, mounts, ['sh', '-c', script]));

  if (result.exit !== 0) {
    return yield* new InvalidTrial({ message: purpose + ' failed: ' + result.errors });
  }

  return result.output.trim();
});

const writeLab = Effect.fn('writeLab')(function* (lab: string, item: Case) {
  const files = yield* FileSystem.FileSystem;

  yield* files.makeDirectory(lab + '/bin', { recursive: true });
  yield* files.makeDirectory(lab + '/state', { recursive: true });
  yield* files.writeFileString(lab + '/state/case.json', JSON.stringify(item.lab?.state ?? null));

  for (const [command, module] of Object.entries(item.lab?.commands ?? {})) {
    const wrapper = '#!/bin/sh\nexec /tools/node /lab/src/' + module + ' "$@"\n';

    yield* files.writeFileString(lab + '/bin/' + command, wrapper);
    yield* files.chmod(lab + '/bin/' + command, executable);
  }
});

const sessionEntry = (session: string, message: Message, index: number) => {
  const parent = index === 0 ? null : messageId(session, index - 1);
  const timestamp = new Date(seededAt + index * second).toISOString();

  const assistant = {
    id: 'msg_seed_' + String(index),
    type: 'message',
    role: 'assistant',
    model: 'seed',
    content: [{ type: 'text', text: message.text }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: 0 },
  };

  const body = message.role === 'user' ? { role: 'user', content: message.text } : assistant;

  return JSON.stringify({
    parentUuid: parent,
    isSidechain: false,
    userType: 'external',
    cwd: '/project',
    sessionId: session,
    type: message.role,
    message: body,
    uuid: messageId(session, index),
    timestamp,
  });
};

// Writes earlier turns as a saved session, so the first prompt resumes a conversation in progress.
const writeHistory = Effect.fn('writeHistory')(function* (
  profile: string,
  session: string,
  history: readonly Message[],
) {
  const files = yield* FileSystem.FileSystem;
  const lines = history.map((message, index) => sessionEntry(session, message, index));
  const target = profile + sessionFolder + '/' + session + '.jsonl';

  yield* files.makeDirectory(profile + sessionFolder, { recursive: true });
  yield* files.writeFileString(target, lines.join('\n'));
});

export const prepare = Effect.fn('prepare')(function* (
  directory: string,
  item: Case,
  bundles: Bundles,
  tools: Tools,
  session: string,
) {
  const files = yield* FileSystem.FileSystem;

  const mounts: Mounts = {
    project: directory + '/project',
    profile: directory + '/profile',
    resolver: directory + '/resolv.conf',
    lab: directory + '/lab',
  };

  if (item.lab?.browser === true) {
    mounts.browser = yield* locateBrowser();
  }

  yield* files.writeFileString(mounts.resolver, resolverConfig);
  yield* writeTree(mounts.project, item.files);
  yield* git(mounts.project, ['init', '-q', '-b', 'main']);
  yield* git(mounts.project, ['add', '-A']);
  yield* git(mounts.project, ['commit', '-q', '--allow-empty', '-m', 'Fixture']);
  yield* writeLab(mounts.lab, item);

  if (item.setup !== undefined) {
    yield* offline(tools, mounts, item.setup, 'Case setup');
  }

  const tree = yield* offline(tools, mounts, baseline, 'Recording the baseline');

  yield* files.makeDirectory(mounts.profile + '/skills', { recursive: true });

  for (const [name, bundle] of Object.entries(bundles)) {
    yield* writeTree(mounts.profile + '/skills/' + name, bundle);
  }

  yield* files.writeFileString(mounts.profile + '/.claude.json', '{"hasCompletedOnboarding":true}');
  yield* files.writeFileString(mounts.profile + '/.credentials.json', '');

  if (item.history !== undefined && item.history.length > 0) {
    yield* writeHistory(mounts.profile, session, item.history);
  }

  return { mounts, tree };
});

export const inspect = Effect.fn('inspect')(function* (tools: Tools, mounts: Mounts, tree: string) {
  const command = inspectArgs(tools, mounts, ['node', '-e', inspection, tree]);
  const result = yield* execute(tools.bwrap, command);

  if (result.exit !== 0) {
    return yield* new InvalidTrial({ message: 'Cannot inspect the project: ' + result.errors });
  }

  return yield* decodeInspection(result.output);
});

// Agent code can hang, so the check gets a deadline and a timeout counts as its failure.
const verifySeconds = '120';
const timedOut = 124;

// Runs the case's own check on the final project, offline, so it may execute what the agent wrote.
export const verify = Effect.fn('verify')(function* (
  tools: Tools,
  mounts: Mounts,
  script: string | undefined,
) {
  if (script === undefined) {
    return null;
  }

  const command = ['timeout', '--kill-after=10', verifySeconds, 'sh', '-c', script];
  const result = yield* execute(tools.bwrap, inspectArgs(tools, mounts, command));
  const notice = result.exit === timedOut ? 'verify timed out\n' : '';

  return { exit: result.exit, output: result.output + result.errors + notice };
});
