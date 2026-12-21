import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { inspectArgs, resolverConfig, sandboxArgs } from './sandbox.ts';
import { prepareSandbox } from './testing.ts';

const script = [
  'printf "home:%s\\n" "$(ls -A "$HOME" | tr "\\n" " ")"',
  'printf "outside:%s\\n" "$(cat "$1" 2>/dev/null || echo hidden)"',
  'printf "login:%s\\n" "$(cat "$HOME/.claude/.credentials.json")"',
  'printf "refreshed" > "$HOME/.claude/.credentials.json"',
  'printf "inside" > /project/written',
  'printf "tool:%s\\n" "$(claude)"',
  'printf "env:%s\\n" "$(env | grep -c TOKEN)"',
  'printf "dns:%s\\n" "$(cat /etc/resolv.conf)"',
  'printf "lab:%s\\n" "$(ls /lab | tr "\\n" " ")"',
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
      'lab:bin host node_modules src state ',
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
  10_000,
);

const inspection = [
  'printf "home:%s\\n" "$(ls -A /home | tr "\\n" " ")"',
  'printf "tools:%s\\n" "$(ls /tools | tr "\\n" " ")"',
  'printf "lab:%s\\n" "$(ls /lab | tr "\\n" " ")"',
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
      'lab:state ',
      'net:lo ',
      'git:0',
      'node:1',
      '',
    ]);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
