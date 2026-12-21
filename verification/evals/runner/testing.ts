import { Config, Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { inspect, prepare, verify } from './project.ts';
import { resolverConfig, sandboxArgs } from './sandbox.ts';
import type { Mounts, Tools } from './sandbox.ts';
import type { Case, Observation } from './suite.ts';

const executable = 0o755;

// The conda build of pasta reports on stderr when it falls back from its AVX2 binary.
const withoutNotices = (output: string) =>
  output.split('\n').filter((line) => !line.startsWith("Can't run AVX2"));

// Real sandbox tools around a fake Claude Code, for tests that run commands in the trial sandbox.
export const prepareSandbox = Effect.fn('prepareSandbox')(function* () {
  const files = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');
  const repository = yield* files.realPath('.');
  const root = yield* files.makeTempDirectoryScoped();

  const locate = (name: string) =>
    spawner.string(ChildProcess.make('sh', ['-c', 'command -v ' + name], { env: { PATH: path } }));

  for (const folder of ['project', 'profile', 'lab/bin', 'lab/host', 'lab/state']) {
    yield* files.makeDirectory(root + '/' + folder, { recursive: true });
  }

  yield* files.writeFileString(root + '/secret', 'host data');
  yield* files.writeFileString(root + '/credentials.json', 'login');
  yield* files.writeFileString(root + '/profile/.credentials.json', '');
  yield* files.writeFileString(root + '/resolv.conf', resolverConfig);
  yield* files.writeFileString(root + '/claude', '#!/bin/sh\necho fake-claude\n');
  yield* files.chmod(root + '/claude', executable);

  const tools: Tools = {
    pasta: (yield* locate('pasta')).trim(),
    bwrap: (yield* locate('bwrap')).trim(),
    claude: root + '/claude',
    node: yield* files.realPath((yield* locate('node')).trim()),
    credentials: root + '/credentials.json',
    labs: repository + '/verification/evals/labs',
    hosts: repository + '/verification/evals/hosts',
    modules: repository + '/node_modules',
  };

  const mounts: Mounts = {
    profile: root + '/profile',
    project: root + '/project',
    resolver: root + '/resolv.conf',
    lab: root + '/lab',
  };

  const launch = Effect.fn('launch')(function* (args: readonly string[]) {
    const [command = '', ...rest] = args;
    const env = { PATH: path, GH_TOKEN: 'host-token' };
    const output = ChildProcess.make(command, rest, { env });

    return withoutNotices(yield* spawner.string(output, { includeStderr: true }));
  });

  return { root, tools, mounts, launch };
});

// Sets a case up as a trial would, runs a shell script in the agent's place, offline, and scores
// the result. With `traced`, the trace shows the script as the agent's one Bash call.
export const playCase = Effect.fn('playCase')(function* (
  item: Case,
  given?: string,
  options?: { traced?: boolean },
) {
  const script = given ?? 'true';
  const files = yield* FileSystem.FileSystem;
  const sandbox = yield* prepareSandbox();
  const directory = sandbox.root + '/trial';

  yield* files.makeDirectory(directory);

  const { mounts, tree } = yield* prepare(directory, item, {}, sandbox.tools, 'session');
  const agent = sandboxArgs(sandbox.tools, mounts, ['sh', '-c', script], item.writable);
  const offline = agent.slice(agent.indexOf(sandbox.tools.bwrap));
  const output = yield* sandbox.launch([offline[0] ?? '', '--unshare-net', ...offline.slice(1)]);
  const inspected = yield* inspect(sandbox.tools, mounts, tree);
  const verification = yield* verify(sandbox.tools, mounts, item.verify);
  const reply = output.join('\n');
  const call = { tool: 'Bash', input: JSON.stringify({ command: script }) };
  const actions = options?.traced === true ? [call] : [];

  const observation: Observation = {
    replies: [reply],
    actions,
    turns: [{ reply, actions, selected: [] }],
    selected: [],
    files: inspected.files,
    gitFiles: inspected.gitFiles,
    lab: inspected.lab,
    verification,
    installed: [],
    status: inspected.status,
    log: inspected.log,
    patch: inspected.patch,
    changed: inspected.changed,
  };

  return { reply, checks: item.checks?.(observation) ?? {}, observation, mounts };
});
