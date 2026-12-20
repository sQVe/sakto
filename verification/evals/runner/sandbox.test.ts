import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Config, Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import { inspectArgs, sandboxArgs } from './sandbox.ts';

const script = [
  'printf "home:%s\\n" "$(ls -A "$HOME" | tr "\\n" " ")"',
  'printf "outside:%s\\n" "$(cat "$1" 2>/dev/null || echo hidden)"',
  'printf "login:%s\\n" "$(cat "$HOME/.claude/.credentials.json")"',
  'printf "refreshed" > "$HOME/.claude/.credentials.json"',
  'printf "inside" > /project/written',
  'printf "tool:%s\\n" "$(claude)"',
  'printf "env:%s\\n" "$(env | grep -c TOKEN)"',
].join('; ');

it.live('hides the host and exposes only the project, profile, login and tools', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Config.String('PATH');
    const root = yield* files.makeTempDirectoryScoped();

    const locate = (name: string) =>
      spawner.string(
        ChildProcess.make('sh', ['-c', 'command -v ' + name], { env: { PATH: path } }),
      );

    const bwrap = (yield* locate('bwrap')).trim();
    const node = yield* files.realPath((yield* locate('node')).trim());

    yield* Effect.forEach(['project', 'profile'], (name) => files.makeDirectory(root + '/' + name));
    yield* files.writeFileString(root + '/secret', 'host data');
    yield* files.writeFileString(root + '/credentials.json', 'login');
    yield* files.writeFileString(root + '/profile/.credentials.json', '');
    yield* files.writeFileString(root + '/claude', '#!/bin/sh\necho fake-claude\n');
    yield* files.chmod(root + '/claude', 0o755);

    const tools = {
      bwrap,
      claude: root + '/claude',
      node,
      credentials: root + '/credentials.json',
    };

    const mounts = { profile: root + '/profile', project: root + '/project' };
    const args = sandboxArgs(tools, mounts, ['sh', '-c', script, 'sh', root + '/secret']);

    const output = yield* spawner.string(
      ChildProcess.make(bwrap, args, { env: { PATH: path, GH_TOKEN: 'host-token' } }),
      { includeStderr: true },
    );

    expect(output.split('\n')).toEqual([
      'home:.claude ',
      'outside:hidden',
      'login:login',
      'tool:fake-claude',
      'env:0',
      '',
    ]);

    expect(yield* files.readFileString(root + '/credentials.json')).toBe('refreshed');
    expect(yield* files.readFileString(root + '/project/written')).toBe('inside');
  }).pipe(Effect.provide(NodeServices.layer)),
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
    const files = yield* FileSystem.FileSystem;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Config.String('PATH');
    const root = yield* files.makeTempDirectoryScoped();

    const locate = (name: string) =>
      spawner.string(
        ChildProcess.make('sh', ['-c', 'command -v ' + name], { env: { PATH: path } }),
      );

    const bwrap = (yield* locate('bwrap')).trim();
    const node = yield* files.realPath((yield* locate('node')).trim());
    const tools = { bwrap, claude: '/absent', node, credentials: '/absent' };

    yield* files.makeDirectory(root + '/project');

    const args = inspectArgs(tools, root + '/project', ['sh', '-c', inspection]);

    const output = yield* spawner.string(ChildProcess.make(bwrap, args, { env: { PATH: path } }), {
      includeStderr: true,
    });

    expect(output.split('\n')).toEqual(['home:', 'tools:node ', 'net:lo ', 'git:0', 'node:1', '']);
  }).pipe(Effect.provide(NodeServices.layer)),
);
