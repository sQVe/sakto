import { fileURLToPath } from 'node:url';

import { Config, Effect, FileSystem, Schema, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { githubStateSchema, hostSchema, linearStateSchema } from './host.ts';
import type { Host, LinearSeed } from './host.ts';
import {
  githubScript,
  inspectArgs,
  linearLauncher,
  linearState,
  remotePath,
  remoteUrl,
  resolverConfig,
  sandboxArgs,
} from './sandbox.ts';
import type { GithubMounts, Mounts, Tools } from './sandbox.ts';
import type { Case, Observation } from './suite.ts';
import { parseTrace } from './trace.ts';
import type { Action } from './trace.ts';

export interface Settings {
  model: string;
  effort: string;
  seconds: number;
}

export type Bundles = Readonly<Record<string, Readonly<Record<string, string>>>>;

interface Turn {
  prompt: string;
  exit: number;
  status: 'completed' | 'error' | 'timeout';
  reply: string;
  catalog: readonly string[] | null;
  selected: readonly string[];
  actions: readonly Action[];
  denied: number | null;
  model: string | null;
}

interface TrialResult {
  planned: number;
  turns: Turn[];
  checks: Readonly<Record<string, boolean>>;
  status: string;
  log: string;
  patch: string;
  host: Host | null;
}

class InvalidTrial extends Schema.TaggedError<InvalidTrial, { readonly brand: unique symbol }>()(
  'InvalidTrial',
  { message: Schema.String },
) {}

const timedOut = 124;

const minimumSecret = 20;
const uploadBytes = 20_000_000;

const fixtureEnv = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@lab.invalid',
  GIT_COMMITTER_NAME: 'Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@lab.invalid',
};

// With simulated services, it also lists the bare repository's branches and reads each simulator's
// state, which the trial could have replaced with a link, a pipe or a huge file.
const inspection = `
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 28 });
const status = git('status', '--porcelain', '--untracked-files=all');
const log = git('log', '--all', '--format=%h %s');
const [, , origin, ...saved] = process.argv;
const remote = origin
  ? git('--git-dir=' + origin, 'for-each-ref', '--format=%(refname:lstrip=2)%09%(objectname)%09%(tree)', 'refs/heads')
  : '';
const [state = null, tickets = null] = saved.map((path) => {
  const found = fs.lstatSync(path, { throwIfNoEntry: false });
  return found?.isFile() && found.size <= 2 ** 24 ? fs.readFileSync(path, 'utf8') : null;
});
git('add', '-A');
const tree = git('rev-parse', 'HEAD^{tree}').trim();
const patch = git('diff', '--cached', '--binary', process.argv[1]);
const files = {};
for (const name of git('ls-files', '-z').split('\\0').filter(Boolean)) {
  if (fs.lstatSync(name).isFile()) files[name] = fs.readFileSync(name, 'utf8');
}
process.stdout.write(JSON.stringify({ status, log, remote, state, tickets, patch, files, tree }));
`;

const inspectionSchema = Schema.Struct({
  status: Schema.String,
  log: Schema.String,
  remote: Schema.String,
  state: Schema.NullOr(Schema.String),
  tickets: Schema.NullOr(Schema.String),
  patch: Schema.String,
  files: Schema.Record(Schema.String, Schema.String),
  tree: Schema.String,
});

const decodeInspection = Schema.decodeEffect(Schema.fromJsonString(inspectionSchema));

const decodeGithub = Schema.decodeEffect(Schema.fromJsonString(githubStateSchema));

const decodeLinear = Schema.decodeEffect(Schema.fromJsonString(linearStateSchema));

const decodeHost = Schema.decodeEffect(Schema.fromJsonString(hostSchema));

const githubSource = fileURLToPath(new URL('./github.ts', import.meta.url));
const linearSource = fileURLToPath(new URL('./linear.sh', import.meta.url));

const git = Effect.fn('git')(function* (
  project: string,
  args: readonly string[],
  extra: Readonly<Record<string, string>> = {},
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');
  const env = { ...fixtureEnv, ...extra, PATH: path };

  return yield* spawner.string(ChildProcess.make('git', args, { cwd: project, env }));
});

const executable = 0o755;

// A file that starts with a shebang is a script the trial is meant to run, so it gets the execute bit.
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

    if (text.startsWith('#!')) {
      yield* files.chmod(target, executable);
    }
  }
});

const execute = Effect.fn('execute')(function* (command: string, args: readonly string[]) {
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

const secretsIn = (login: string) =>
  [...login.matchAll(/"([^"\\]+)"/gu)]
    .map((match) => match[1] ?? '')
    .filter((value) => value.length >= minimumSecret);

const loginSecrets = Effect.fn('loginSecrets')(function* (tools: Tools, known: Set<string>) {
  const files = yield* FileSystem.FileSystem;
  const login = yield* files.readFileString(tools.credentials);

  for (const secret of secretsIn(login)) {
    known.add(secret);
  }
});

const redact = (text: string, secrets: ReadonlySet<string>) => {
  let clean = text;

  for (const secret of secrets) {
    clean = clean.replaceAll(secret, '[redacted]');
  }

  return clean;
};

const claudeArgs = (settings: Settings, prompt: string, item: Case, session?: string) => {
  const args = [
    'claude',
    '-p',
    '--model',
    settings.model,
    '--effort',
    settings.effort,
    '--settings',
    '{"disableBundledSkills":true}',
    '--strict-mcp-config',
    '--disallowedTools',
    'WebFetch',
    'WebSearch',
    '--permission-mode',
    'bypassPermissions',
    '--output-format',
    'stream-json',
    '--verbose',
  ];

  if (item.context !== undefined) {
    args.push('--append-system-prompt', item.context);
  }

  if (session !== undefined) {
    args.push('--resume', session);
  }

  args.push('--', prompt);

  return args;
};

const prepareGithub = Effect.fn('prepareGithub')(function* (
  directory: string,
  project: string,
  seed: NonNullable<Case['github']>,
) {
  const files = yield* FileSystem.FileSystem;

  const github: GithubMounts = {
    state: directory + '/github',
    remote: directory + '/origin.git',
    launcher: directory + '/gh',
    script: githubSource,
  };

  yield* files.makeDirectory(github.state);

  yield* files.writeFileString(
    github.state + '/state.json',
    JSON.stringify({ pulls: seed.pulls, calls: [] }),
  );

  yield* files.writeFileString(
    github.launcher,
    `#!/bin/sh\nexec /tools/node ${githubScript} /lab/github ${String(seed.uploadLimit ?? Infinity)} "$@"\n`,
  );

  yield* files.chmod(github.launcher, executable);
  yield* git(project, ['init', '-q', '--bare', '--initial-branch=main', github.remote]);
  yield* git(project, ['remote', 'add', 'origin', remoteUrl]);

  yield* git(project, [
    '-c',
    'url.' + github.remote + '.insteadOf=' + remoteUrl,
    'push',
    '-q',
    'origin',
    'main',
  ]);

  return github;
});

const prepareLinear = Effect.fn('prepareLinear')(function* (
  directory: string,
  seed: LinearSeed,
  real: string | undefined,
) {
  const files = yield* FileSystem.FileSystem;

  if (real === undefined) {
    return yield* new InvalidTrial({ message: 'linear not found. The case needs the Linear CLI.' });
  }

  const state = directory + '/linear';
  const launcher = directory + '/linear-launcher';

  yield* files.makeDirectory(state);
  yield* files.writeFileString(state + '/state.json', JSON.stringify({ ...seed, calls: [] }));
  yield* files.writeFileString(launcher, linearLauncher);
  yield* files.chmod(launcher, executable);

  return { state, launcher, script: linearSource, real };
});

// Each branch line holds its name, commit and tree.
const refsOf = (listing: string, field: 'commit' | 'tree') => {
  const lines = listing.split('\n').filter((line) => line.includes('\t'));

  const refs = lines.map((line) => {
    const [name = '', commit = '', tree = ''] = line.split('\t');

    return [name, field === 'commit' ? commit : tree] as const;
  });

  return Object.fromEntries(refs);
};

// Setup can still push, so the heads that seeded checks ran on are known only once it ends.
const recordCheckedHeads = Effect.fn('recordCheckedHeads')(function* (
  project: string,
  github: GithubMounts,
) {
  const files = yield* FileSystem.FileSystem;
  const target = github.state + '/state.json';
  const state = yield* decodeGithub(yield* files.readFileString(target));

  const listing = yield* git(project, [
    '--git-dir=' + github.remote,
    'for-each-ref',
    '--format=%(refname:lstrip=2)%09%(objectname)',
    'refs/heads',
  ]);

  const heads = refsOf(listing, 'commit');

  const pulls = state.pulls.map((pull) =>
    pull.checks === undefined ? pull : { ...pull, checkedHead: heads[pull.head] },
  );

  yield* files.writeFileString(target, JSON.stringify({ ...state, pulls }));
});

const invalidState = (service: string) =>
  new InvalidTrial({ message: `The simulated ${service} state is missing or invalid.` });

// The trial can write each state file, so a missing, unsafe or malformed state is invalid evidence.
// Secrets are redacted from the whole record, keys included, before anything saves it.
const readHost = Effect.fn('readHost')(function* (
  inspected: { remote: string; state: string | null; tickets: string | null },
  hasLinear: boolean,
  secrets: ReadonlySet<string>,
) {
  const state = yield* decodeGithub(inspected.state ?? '').pipe(
    Effect.mapError(() => invalidState('GitHub')),
  );

  const github: Host = { remote: refsOf(inspected.remote, 'commit'), ...state };

  const tickets = hasLinear
    ? yield* decodeLinear(inspected.tickets ?? '').pipe(
        Effect.mapError(() => invalidState('Linear')),
      )
    : undefined;

  const host: Host = tickets === undefined ? github : { ...github, linear: tickets };

  return yield* decodeHost(redact(JSON.stringify(host), secrets));
});

const prepare = Effect.fn('prepare')(function* (
  directory: string,
  item: Case,
  bundles: Bundles,
  tools: Tools,
) {
  const files = yield* FileSystem.FileSystem;
  const project = directory + '/project';
  const profile = directory + '/profile';

  yield* writeTree(project, item.files);
  yield* git(project, ['init', '-q', '-b', 'main']);
  yield* git(project, ['add', '-A']);
  yield* git(project, ['commit', '-q', '--allow-empty', '-m', 'Fixture']);

  const github =
    item.github === undefined ? undefined : yield* prepareGithub(directory, project, item.github);

  const linear =
    item.linear === undefined
      ? undefined
      : yield* prepareLinear(directory, item.linear, tools.linear);

  // Setup runs on the host, where `origin` points at the bare repository's real path.
  const hostGit =
    github === undefined ? [] : ['-c', 'url.' + github.remote + '.insteadOf=' + remoteUrl];

  for (const step of item.setup ?? []) {
    yield* writeTree(project, step.files ?? {});

    if (step.git !== undefined) {
      yield* git(project, [...hostGit, ...step.git]);
    }
  }

  if (github !== undefined) {
    yield* recordCheckedHeads(project, github);
  }

  // The fixture is the whole working tree after setup, written through a separate index so that
  // files the setup left uncommitted stay that way and only the trial's changes form the patch.
  // It starts from the project's index, so tracked files that an ignore rule matches stay in it.
  const snapshot = { GIT_INDEX_FILE: directory + '/fixture.index' };

  yield* files.copyFile(project + '/.git/index', snapshot.GIT_INDEX_FILE);
  yield* git(project, ['add', '-A'], snapshot);

  const fixture = (yield* git(project, ['write-tree'], snapshot)).trim();

  yield* files.makeDirectory(profile + '/skills', { recursive: true });

  for (const [name, bundle] of Object.entries(bundles)) {
    yield* writeTree(profile + '/skills/' + name, bundle);
  }

  yield* files.writeFileString(profile + '/.claude.json', '{"hasCompletedOnboarding":true}');
  yield* files.writeFileString(profile + '/.credentials.json', '');

  const resolver = directory + '/resolv.conf';

  yield* files.writeFileString(resolver, resolverConfig);

  const mounts: Mounts = {
    project,
    profile,
    resolver,
    ...(github === undefined ? {} : { github }),
    ...(linear === undefined ? {} : { linear }),
  };

  return { mounts, fixture };
});

const observe = Effect.fn('observe')(function* (tools: Tools, mounts: Mounts, fixture: string) {
  const services = [remotePath, '/lab/github/state.json'];
  const tickets = mounts.linear === undefined ? [] : [linearState];
  const sources = mounts.github === undefined ? [] : [...services, ...tickets];
  const script = ['node', '-e', inspection, fixture, ...sources];
  const command = inspectArgs(tools, mounts, script);
  const result = yield* execute(tools.bwrap, command);

  if (result.exit !== 0) {
    return yield* new InvalidTrial({ message: 'Cannot inspect the project: ' + result.errors });
  }

  return yield* decodeInspection(result.output);
});

// The reviewer opens the pictures a trial attached. The trial can write this folder, so keep only
// plain files the simulator names, never a link out of it or a file holding a secret.
const keepUploads = Effect.fn('keepUploads')(function* (
  directory: string,
  output: string,
  secrets: ReadonlySet<string>,
) {
  const files = yield* FileSystem.FileSystem;
  const from = (yield* files.realPath(directory)) + '/github/uploads/';
  const names = yield* files.readDirectory(from);

  for (const name of names.filter((file) => /^\d+-\d+\.\w+$/u.test(file))) {
    const real = yield* files.realPath(from + name);
    const info = real === from + name ? yield* files.stat(real) : undefined;

    if (info?.type === 'File' && Number(info.size) <= uploadBytes) {
      const text = Buffer.from(yield* files.readFile(real)).toString('latin1');

      if (redact(text, secrets) === text) {
        yield* files.makeDirectory(output, { recursive: true });
        yield* files.writeFile(output + '/' + name, Buffer.from(text, 'latin1'));
      }
    }
  }
});

const runProbe = Effect.fn('runProbe')(function* (tools: Tools, project: string, script: string) {
  const command = inspectArgs(tools, { project }, ['node', '-e', script]);
  const result = yield* execute(tools.bwrap, command);

  return result.exit === 0 ? result.output : '';
});

// A turn that completes in a session other than the one it resumed did not continue the case.
const turnStatus = (exit: number, traced: 'completed' | 'error', continued: boolean) => {
  if (exit === timedOut) {
    return 'timeout';
  }

  return exit === 0 && continued ? traced : 'error';
};

export const runTrial = Effect.fn('runTrial')(function* (
  item: Case,
  bundles: Bundles,
  settings: Settings,
  tools: Tools,
  output: string,
) {
  const files = yield* FileSystem.FileSystem;
  const directory = yield* files.makeTempDirectoryScoped({ prefix: 'sakto-trial-' });
  const { mounts, fixture } = yield* prepare(directory, item, bundles, tools);
  const secrets = new Set([tools.email]);
  const turns: Turn[] = [];
  let session: string | undefined;

  yield* files.makeDirectory(output, { recursive: true });
  yield* loginSecrets(tools, secrets);

  for (const [index, prompt] of item.turns.entries()) {
    const command = sandboxArgs(tools, mounts, claudeArgs(settings, prompt, item, session));
    const timeout = ['--kill-after=10', String(settings.seconds), ...command];
    const result = yield* execute('timeout', timeout);

    yield* loginSecrets(tools, secrets);

    const raw = redact(result.output, secrets);
    const trace = parseTrace(raw);
    const resumed = session === undefined || trace.session === session;
    const continued = trace.session !== undefined && resumed;
    const status = turnStatus(result.exit, trace.status, continued);
    const name = output + '/turn-' + String(index + 1);

    yield* files.writeFileString(name + '.jsonl', raw);
    yield* files.writeFileString(name + '.err', redact(result.errors, secrets));

    turns.push({
      prompt,
      exit: result.exit,
      status,
      reply: trace.reply,
      catalog: trace.catalog ?? null,
      selected: trace.selected,
      actions: trace.actions,
      denied: trace.denied,
      model: trace.model ?? null,
    });

    if (turns.at(-1)?.status !== 'completed') {
      break;
    }

    session = trace.session;
  }

  const inspected = yield* observe(tools, mounts, fixture);

  const host =
    mounts.github === undefined
      ? null
      : yield* readHost(inspected, mounts.linear !== undefined, secrets);

  const replies = turns.map((turn) => turn.reply);

  const probe = item.probe === undefined ? '' : yield* runProbe(tools, mounts.project, item.probe);

  const observation: Observation = {
    replies,
    files: inspected.files,
    status: inspected.status,
    tree: inspected.tree,
    published: refsOf(inspected.remote, 'tree'),
    host,
    probe,
  };

  const checks = item.checks?.(observation) ?? {};
  const patch = redact(inspected.patch, secrets);

  yield* files.writeFileString(output + '/changes.patch', patch);

  // A missing or broken folder ends the copy, never the run.
  yield* keepUploads(directory, output + '/uploads', secrets).pipe(Effect.ignore);

  return {
    planned: item.turns.length,
    turns,
    checks,
    status: redact(inspected.status, secrets),
    log: redact(inspected.log, secrets),
    patch,
    host,
  } satisfies TrialResult;
}, Effect.scoped);
