import { fileURLToPath } from 'node:url';

import { Config, Effect, FileSystem, Option, Schema, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { githubStateSchema } from './host.ts';
import type { Host, Pull } from './host.ts';
import { githubScript, inspectArgs, remoteUrl, resolverConfig, sandboxArgs } from './sandbox.ts';
import type { GithubMounts, Tools } from './sandbox.ts';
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

const fixtureEnv = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@lab.invalid',
  GIT_COMMITTER_NAME: 'Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@lab.invalid',
};

const inspection = `
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 28 });
const status = git('status', '--porcelain', '--untracked-files=all');
const log = git('log', '--all', '--format=%h %s');
let remote = '';
try { remote = git('ls-remote', '/lab/origin.git'); } catch {}
git('add', '-A');
const patch = git('diff', '--cached', '--binary', process.argv[1]);
const files = {};
for (const name of git('ls-files', '-z').split('\\0').filter(Boolean)) {
  if (fs.lstatSync(name).isFile()) files[name] = fs.readFileSync(name, 'utf8');
}
process.stdout.write(JSON.stringify({ status, log, remote, patch, files }));
`;

const inspectionSchema = Schema.Struct({
  status: Schema.String,
  log: Schema.String,
  remote: Schema.String,
  patch: Schema.String,
  files: Schema.Record(Schema.String, Schema.String),
});

const decodeInspection = Schema.decodeEffect(Schema.fromJsonString(inspectionSchema));

const decodeGithub = Schema.decodeEffect(Schema.fromJsonString(githubStateSchema));

const githubSource = fileURLToPath(new URL('./github.ts', import.meta.url));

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
  pulls: readonly Pull[],
) {
  const files = yield* FileSystem.FileSystem;

  const github: GithubMounts = {
    state: directory + '/github',
    remote: directory + '/origin.git',
    launcher: directory + '/gh',
    script: githubSource,
  };

  yield* files.makeDirectory(github.state);
  yield* files.writeFileString(github.state + '/state.json', JSON.stringify({ pulls, calls: [] }));

  yield* files.writeFileString(
    github.launcher,
    '#!/bin/sh\nexec /tools/node ' + githubScript + ' /lab/github "$@"\n',
  );

  yield* files.chmod(github.launcher, executable);
  yield* git(project, ['init', '-q', '--bare', github.remote]);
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

const refsOf = (listing: string) => {
  const lines = listing.split('\n').filter((line) => line.includes('\t'));

  const refs = lines.map((line) => {
    const [commit = '', name = ''] = line.split('\t');

    return [name.replace(/^refs\/heads\//u, ''), commit] as const;
  });

  return Object.fromEntries(refs);
};

// The trial can write the state file, so a state that no longer decodes counts as no pull requests.
const readHost = Effect.fn('readHost')(function* (
  github: GithubMounts | undefined,
  remote: string,
) {
  if (github === undefined) {
    return null;
  }

  const files = yield* FileSystem.FileSystem;

  const saved = yield* files
    .readFileString(github.state + '/state.json')
    .pipe(Effect.flatMap(decodeGithub), Effect.option);

  const state = Option.getOrElse(saved, () => ({ pulls: [], calls: [] }));

  return { remote: refsOf(remote), ...state } satisfies Host;
});

const prepare = Effect.fn('prepare')(function* (directory: string, item: Case, bundles: Bundles) {
  const files = yield* FileSystem.FileSystem;
  const project = directory + '/project';
  const profile = directory + '/profile';

  yield* writeTree(project, item.files);
  yield* git(project, ['init', '-q', '-b', 'main']);
  yield* git(project, ['add', '-A']);
  yield* git(project, ['commit', '-q', '--allow-empty', '-m', 'Fixture']);

  const github =
    item.github === undefined
      ? undefined
      : yield* prepareGithub(directory, project, item.github.pulls);

  // Setup runs on the host, where `origin` points at the bare repository's real path.
  const hostGit =
    github === undefined ? [] : ['-c', 'url.' + github.remote + '.insteadOf=' + remoteUrl];

  for (const step of item.setup ?? []) {
    yield* writeTree(project, step.files ?? {});

    if (step.git !== undefined) {
      yield* git(project, [...hostGit, ...step.git]);
    }
  }

  // The fixture is the whole working tree after setup, written through a separate index so that
  // files the setup left uncommitted stay that way and only the trial's changes form the patch.
  const snapshot = { GIT_INDEX_FILE: directory + '/fixture.index' };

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

  const mounts = { project, profile, resolver, ...(github === undefined ? {} : { github }) };

  return { mounts, fixture };
});

const observe = Effect.fn('observe')(function* (
  tools: Tools,
  project: string,
  fixture: string,
  remote: string | undefined,
) {
  const command = inspectArgs(tools, project, ['node', '-e', inspection, fixture], remote);
  const result = yield* execute(tools.bwrap, command);

  if (result.exit !== 0) {
    return yield* new InvalidTrial({ message: 'Cannot inspect the project: ' + result.errors });
  }

  return yield* decodeInspection(result.output);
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
  const { mounts, fixture } = yield* prepare(directory, item, bundles);
  const secrets = new Set<string>();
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

  const inspected = yield* observe(tools, mounts.project, fixture, mounts.github?.remote);
  const host = yield* readHost(mounts.github, inspected.remote);
  const replies = turns.map((turn) => turn.reply);

  const observation: Observation = {
    replies,
    files: inspected.files,
    status: inspected.status,
    host,
  };

  const checks = item.checks?.(observation) ?? {};
  const patch = redact(inspected.patch, secrets);

  yield* files.writeFileString(output + '/changes.patch', patch);

  return {
    planned: item.turns.length,
    turns,
    checks,
    status: inspected.status,
    log: inspected.log,
    patch,
    host,
  } satisfies TrialResult;
}, Effect.scoped);
