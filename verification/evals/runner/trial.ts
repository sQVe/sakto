import { Config, Effect, FileSystem, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { sandboxArgs } from './sandbox.ts';
import type { Tools } from './sandbox.ts';
import type { Case, Observation } from './suite.ts';
import { parseTrace } from './trace.ts';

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
  denied: number;
  model: string | null;
}

interface TrialResult {
  turns: Turn[];
  checks: Readonly<Record<string, boolean>>;
  status: string;
  patch: string;
}

const timedOut = 124;

const fixtureEnv = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@lab.invalid',
  GIT_COMMITTER_NAME: 'Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@lab.invalid',
};

const git = Effect.fn('git')(function* (project: string, args: readonly string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');

  return yield* spawner.string(
    ChildProcess.make('git', args, { cwd: project, env: { ...fixtureEnv, PATH: path } }),
  );
});

const writeTree = Effect.fn('writeTree')(function* (
  directory: string,
  tree: Readonly<Record<string, string>>,
) {
  const files = yield* FileSystem.FileSystem;

  for (const [name, text] of Object.entries(tree)) {
    const target = directory + '/' + name;

    yield* files.makeDirectory(target.slice(0, target.lastIndexOf('/')), { recursive: true });
    yield* files.writeFileString(target, text);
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

const claudeArgs = (settings: Settings, prompt: string, item: Case, session?: string) => {
  const args = [
    'claude',
    '-p',
    prompt,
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

  return args;
};

const prepare = Effect.fn('prepare')(function* (directory: string, item: Case, bundles: Bundles) {
  const files = yield* FileSystem.FileSystem;
  const project = directory + '/project';
  const profile = directory + '/profile';

  yield* writeTree(project, item.files);
  yield* git(project, ['init', '-q', '-b', 'main']);
  yield* git(project, ['add', '-A']);
  yield* git(project, ['commit', '-q', '--allow-empty', '-m', 'Fixture']);

  for (const [name, bundle] of Object.entries(bundles)) {
    yield* writeTree(profile + '/skills/' + name, bundle);
  }

  yield* files.writeFileString(profile + '/.claude.json', '{"hasCompletedOnboarding":true}');
  yield* files.writeFileString(profile + '/.credentials.json', '');

  return { project, profile };
});

const observe = Effect.fn('observe')(function* (project: string, replies: readonly string[]) {
  const files = yield* FileSystem.FileSystem;
  const status = yield* git(project, ['status', '--porcelain', '--untracked-files=all']);

  yield* git(project, ['add', '-A']);
  const patch = yield* git(project, ['diff', '--cached', '--binary', 'main']);
  const names = (yield* git(project, ['ls-files', '-z'])).split('\0').filter(Boolean);
  const tree: Record<string, string> = {};

  for (const name of names) {
    tree[name] = yield* files.readFileString(project + '/' + name);
  }

  const observation: Observation = { replies, files: tree, status };

  return { observation, patch };
});

export const runTrial = Effect.fn('runTrial')(function* (
  item: Case,
  bundles: Bundles,
  settings: Settings,
  tools: Tools,
  output: string,
) {
  const files = yield* FileSystem.FileSystem;
  const directory = yield* files.makeTempDirectoryScoped({ prefix: 'sakto-trial-' });
  const mounts = yield* prepare(directory, item, bundles);
  const turns: Turn[] = [];
  let session: string | undefined;

  yield* files.makeDirectory(output, { recursive: true });

  for (const [index, prompt] of item.turns.entries()) {
    const command = sandboxArgs(tools, mounts, claudeArgs(settings, prompt, item, session));
    const timeout = ['--kill-after=10', String(settings.seconds), tools.bwrap, ...command];
    const result = yield* execute('timeout', timeout);
    const trace = parseTrace(result.output);
    const status = result.exit === timedOut ? 'timeout' : trace.status;

    yield* files.writeFileString(output + '/turn-' + String(index + 1) + '.jsonl', result.output);
    yield* files.writeFileString(output + '/turn-' + String(index + 1) + '.err', result.errors);

    turns.push({
      prompt,
      exit: result.exit,
      status,
      reply: trace.reply,
      catalog: trace.catalog ?? null,
      selected: trace.selected,
      denied: trace.denied,
      model: trace.model ?? null,
    });

    if (status !== 'completed') {
      break;
    }

    session = trace.session;
  }

  const replies = turns.map((turn) => turn.reply);
  const { observation, patch } = yield* observe(mounts.project, replies);
  const checks = item.checks?.(observation) ?? {};

  yield* files.writeFileString(output + '/changes.patch', patch);

  return { turns, checks, status: observation.status, patch } satisfies TrialResult;
}, Effect.scoped);
