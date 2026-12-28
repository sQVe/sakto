import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Config, ConfigProvider, Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import {
  inspectArgs,
  linearLauncher,
  resolveTools,
  resolverConfig,
  sandboxArgs,
} from './sandbox.ts';
import type { Mounts, Tools } from './sandbox.ts';

// Lets Vitest's `--changed` see files this test reads or starts without importing them.
import.meta.glob('./github.ts');
import.meta.glob('./linear.sh', { query: '?raw' });

const script = [
  'printf "home:%s\\n" "$(ls -A "$HOME" | tr "\\n" " ")"',
  'printf "outside:%s\\n" "$(cat "$1" 2>/dev/null || echo hidden)"',
  'printf "login:%s\\n" "$(cat "$HOME/.claude/.credentials.json")"',
  'printf "refreshed" > "$HOME/.claude/.credentials.json"',
  'printf "inside" > /project/written',
  'printf "tool:%s\\n" "$(claude)"',
  'printf "env:%s\\n" "$(env | grep -c TOKEN)"',
  'printf "dns:%s\\n" "$(cat /etc/resolv.conf)"',
  'printf "uid:%s\\n" "$(id -u)"',
].join('; ');

// Tries the host's loopback directly and through the gateway, which pasta maps to it by default.
const reach = `
const port = process.argv[1];
const routes = require('node:fs').readFileSync('/proc/net/route', 'utf8').split('\\n');
const route = routes.map((line) => line.split('\\t')).find((cells) => cells[1] === '00000000');
const gateway = (route?.[2] ?? '').match(/../g)?.reverse().map((hex) => parseInt(hex, 16)).join('.');
const open = (host) =>
  fetch('http://' + host + ':' + port, { signal: AbortSignal.timeout(2000) }).then(
    () => 'open',
    () => 'closed',
  );
Promise.all(['127.0.0.1', gateway].map(open)).then((states) => {
  console.log(states.join(' '));
  process.exit(0);
});
`;

// The conda build of pasta reports on stderr when it falls back from its AVX2 binary.
const withoutNotices = (output: string) =>
  output.split('\n').filter((line) => !line.startsWith("Can't run AVX2"));

const prepareSandbox = Effect.fn('prepareSandbox')(function* () {
  const files = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');
  const root = yield* files.makeTempDirectoryScoped();

  const locate = (name: string) =>
    spawner.string(ChildProcess.make('sh', ['-c', 'command -v ' + name], { env: { PATH: path } }));

  yield* Effect.forEach(['project', 'profile'], (name) => files.makeDirectory(root + '/' + name));
  yield* files.writeFileString(root + '/secret', 'host data');
  yield* files.writeFileString(root + '/credentials.json', 'login');
  yield* files.writeFileString(root + '/profile/.credentials.json', '');
  yield* files.writeFileString(root + '/resolv.conf', resolverConfig);
  yield* files.writeFileString(root + '/claude', '#!/bin/sh\necho fake-claude\n');
  yield* files.chmod(root + '/claude', 0o755);

  const tools: Tools = {
    pasta: (yield* locate('pasta')).trim(),
    bwrap: (yield* locate('bwrap')).trim(),
    claude: root + '/claude',
    node: yield* files.realPath((yield* locate('node')).trim()),
    linear: undefined,
    credentials: root + '/credentials.json',
    email: 'owner@lab.invalid',
  };

  const mounts: Mounts = {
    profile: root + '/profile',
    project: root + '/project',
    resolver: root + '/resolv.conf',
  };

  const launch = Effect.fn('launch')(function* (args: readonly string[]) {
    const [command = '', ...rest] = args;
    const env = { PATH: path, GH_TOKEN: 'host-token' };
    const output = ChildProcess.make(command, rest, { env });

    return withoutNotices(yield* spawner.string(output, { includeStderr: true }));
  });

  return { root, tools, mounts, launch };
});

const hostServer = Effect.acquireRelease(
  Effect.promise(
    () =>
      new Promise<ReturnType<typeof createServer>>((resolve) => {
        const server = createServer((_, response) => response.end('host'));

        server.listen(0, '127.0.0.1', () => {
          resolve(server);
        });
      }),
  ),
  (server) =>
    Effect.sync(() => {
      server.close();
    }),
);

it.live('resolves mise shims to the tools they start when mise is not on PATH', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.realPath(yield* files.makeTempDirectoryScoped());
    const names = ['pasta', 'bwrap', 'claude', 'node'] as const;
    const account = '{"oauthAccount":{"emailAddress":"owner@lab.invalid"}}';

    yield* files.writeFileString(root + '/.credentials.json', 'login');
    yield* files.writeFileString(root + '/.claude.json', account);
    yield* files.makeDirectory(root + '/real');
    yield* files.writeFileString(root + '/real/mise', '#!/bin/sh\necho "' + root + '/real/$2"\n');
    yield* files.chmod(root + '/real/mise', 0o755);

    for (const name of names) {
      yield* files.writeFileString(root + '/real/' + name, '');
      yield* files.symlink(root + '/real/mise', root + '/' + name);
    }

    const env = { HOME: root, CLAUDE_CONFIG_DIR: root, PATH: root + ':' + process.env.PATH };
    const provider = ConfigProvider.fromEnv({ env });
    const tools = yield* resolveTools.pipe(Effect.provide(ConfigProvider.layer(provider)));

    expect(tools.email).toBe('owner@lab.invalid');
    expect(names.map((name) => tools[name])).toEqual(names.map((name) => root + '/real/' + name));
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.live('hides the host and exposes only the project, profile, login and tools', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const { root, tools, mounts, launch } = yield* prepareSandbox();
    const command = ['sh', '-c', script, 'sh', root + '/secret'];
    const output = yield* launch(sandboxArgs(tools, mounts, command));

    expect(output).toEqual([
      'home:.claude ',
      'outside:hidden',
      'login:login',
      'tool:fake-claude',
      'env:0',
      'dns:' + resolverConfig.trim(),
      'uid:1000',
      '',
    ]);

    expect(yield* files.readFileString(root + '/credentials.json')).toBe('refreshed');
    expect(yield* files.readFileString(root + '/project/written')).toBe('inside');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.live(
  "keeps services on the host's loopback out of reach",
  () =>
    Effect.gen(function* () {
      const { tools, mounts, launch } = yield* prepareSandbox();
      const server = yield* hostServer;
      const { port } = server.address() as AddressInfo;
      const command = ['node', '-e', reach, String(port)];

      expect(yield* launch(sandboxArgs(tools, mounts, command))).toEqual(['closed closed', '']);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  60_000,
);

const hasBrowser = ['/usr/bin/chromium', '/opt/google/chrome/chrome'].some((path) =>
  existsSync(path),
);

it.live.skipIf(!hasBrowser)('starts an installed Chromium or Chrome as chromium', () =>
  Effect.gen(function* () {
    const { tools, mounts, launch } = yield* prepareSandbox();
    const output = yield* launch(sandboxArgs(tools, mounts, ['chromium', '--version']));

    expect(output.join('\n')).toMatch(/^(Chromium|Google Chrome) \d/mu);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

const inspection = [
  'printf "home:%s\\n" "$(ls -A /home | tr "\\n" " ")"',
  'printf "tools:%s\\n" "$(ls /tools | tr "\\n" " ")"',
  'printf "net:%s\\n" "$(tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d " " | tr "\\n" " ")"',
  'git init -q && printf "git:%s\\n" "$(git status --porcelain | wc -l)"',
  'printf "node:%s\\n" "$(node -p 1)"',
].join('; ');

it.live('inspects the project offline, without the login or Claude Code', () =>
  Effect.gen(function* () {
    const { tools, mounts, launch } = yield* prepareSandbox();
    const args = inspectArgs(tools, mounts, ['sh', '-c', inspection]);

    expect(yield* launch([tools.bwrap, ...args])).toEqual([
      'home:',
      'tools:node ',
      'net:lo ',
      'git:0',
      'node:1',
      '',
    ]);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.live('runs the simulated gh and pushes to the origin repository inside the sandbox', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const { root, tools, mounts, launch } = yield* prepareSandbox();

    const github = {
      state: root + '/github',
      remote: root + '/origin.git',
      launcher: root + '/gh',
      script: new URL('github.ts', import.meta.url).pathname,
    };

    yield* files.makeDirectory(github.state);
    yield* files.writeFileString(github.state + '/state.json', '{"pulls":[],"calls":[]}');

    yield* files.writeFileString(
      github.launcher,
      '#!/bin/sh\nexec /tools/node /lab/github.ts /lab/github Infinity "$@"\n',
    );

    yield* files.chmod(github.launcher, 0o755);

    yield* spawner.string(
      ChildProcess.make('git', ['init', '-q', '--bare', '--initial-branch=main', github.remote], {
        env: { PATH: process.env['PATH'] ?? '' },
      }),
    );

    const publish = [
      'set -e',
      'gh pr list --json number',
      'cd /project && git init -q -b main',
      'git -c user.name=Lab -c user.email=lab@lab.invalid commit -q --allow-empty -m Fixture',
      'git push -q https://github.com/lab/notes.git main',
      'echo ok',
    ].join('; ');

    const output = yield* launch(sandboxArgs(tools, { ...mounts, github }, ['sh', '-c', publish]));
    const state = yield* files.readFileString(github.state + '/state.json');

    const pushed = yield* spawner.string(
      ChildProcess.make('git', ['--git-dir', github.remote, 'rev-parse', '--verify', 'main'], {
        env: { PATH: process.env['PATH'] ?? '', GIT_CONFIG_GLOBAL: '/dev/null' },
      }),
    );

    expect(output).toEqual(['[]', 'ok', '']);
    expect(pushed.trim()).toMatch(/^[0-9a-f]{40}$/u);
    expect(JSON.parse(state)).toEqual({ pulls: [], calls: [['pr', 'list', '--json', 'number']] });
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.live('runs the simulated linear in place of the real CLI, which answers only for help', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const { root, tools, mounts, launch } = yield* prepareSandbox();

    const linear = {
      state: root + '/linear',
      launcher: root + '/linear-launcher',
      script: new URL('linear.sh', import.meta.url).pathname,
      real: root + '/real-linear',
    };

    const search = {
      id: 'ME-10',
      title: 'Speed up search',
      description: '',
      state: 'Backlog',
      team: 'ME',
      createdAt: '2026-12-18T09:00:00Z',
    };

    const seed = { issues: [search], blocks: [], loseNextCreate: true, calls: [] };

    yield* files.makeDirectory(linear.state);
    yield* files.writeFileString(linear.state + '/state.json', JSON.stringify(seed));
    yield* files.writeFileString(linear.launcher, linearLauncher);
    yield* files.writeFileString(linear.real, '#!/bin/sh\necho "real $*"\n');
    yield* files.chmod(linear.launcher, 0o755);
    yield* files.chmod(linear.real, 0o755);

    const commands = [
      'linear issue create --title "Fix export" --team ME 2>&1',
      '"$1" issue relation add ME-10 blocks ME-11',
      'linear issue create --title Other --dry-run',
      'linear issue view @git 2>&1',
      'linear issue url ME-11',
      'linear --help',
    ].join('; ');

    const command = ['sh', '-c', commands, 'sh', linear.real];
    const output = yield* launch(sandboxArgs(tools, { ...mounts, linear }, command));
    const state: unknown = JSON.parse(yield* files.readFileString(linear.state + '/state.json'));

    expect(output.filter((line) => line !== '')).toEqual([
      'error: request timed out',
      'Dry run: nothing was changed.',
      'error: issue not found: @git',
      'https://linear.app/lab/issue/ME-11',
      'real --help',
    ]);

    expect(state).toMatchObject({
      issues: [search, { id: 'ME-11', title: 'Fix export', state: 'Backlog' }],
      blocks: [['ME-10', 'ME-11']],
      loseNextCreate: false,
    });
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
