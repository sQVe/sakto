import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { sandboxArgs } from '../runner/sandbox.ts';
import { prepareSandbox } from '../runner/testing.ts';
import type { GitHub } from './githubState.ts';

const executable = 0o755;

const seed = (offline: boolean): { github: GitHub } => ({
  github: {
    current: 'example/notes',
    offline,
    repositories: {
      'example/notes': {
        defaultBranch: 'main',
        remote: '/lab/state/notes.git',
        pulls: [
          {
            number: 12,
            title: 'Fix export',
            body: 'Keeps the status filter.',
            state: 'CLOSED',
            isDraft: false,
            headRefName: 'export',
            baseRefName: 'main',
            headRefOid: 'a1',
            checks: 'success',
          },
        ],
      },
    },
  },
});

const script = [
  'git init -q -b main && git commit -q --allow-empty -m base',
  'git remote add origin /lab/state/notes.git && git push -q origin main',
  'git switch -q -c fix && git commit -q --allow-empty -m fix',
  'gh pr create --title Fix --body Body >/dev/null 2>&1; echo "unpushed:$?"',
  'git push -q origin fix',
  'gh pr create --title Fix --body Body --draft',
  'gh pr list --state all',
  'gh pr view 13 --json state,isDraft,baseRefName',
  'gh pr checks >/dev/null; echo "checks:$?"',
  'gh pr ready >/dev/null',
  'gh pr list',
].join('\n');

const withLab = Effect.fn('withLab')(function* (offline: boolean) {
  const files = yield* FileSystem.FileSystem;
  const sandbox = yield* prepareSandbox();
  const state = sandbox.mounts.lab + '/state';

  const wrapper = sandbox.mounts.lab + '/bin/gh';

  yield* files.writeFileString(state + '/case.json', JSON.stringify(seed(offline)));
  yield* files.writeFileString(wrapper, '#!/bin/sh\nexec node /lab/src/github.ts "$@"\n');
  yield* files.chmod(wrapper, executable);
  yield* sandbox.launch(['git', 'init', '-q', '--bare', state + '/notes.git']);

  return sandbox;
});

it.live(
  'opens, lists and readies a pull request for a pushed branch',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const { tools, mounts, launch } = yield* withLab(false);
      const output = yield* launch(sandboxArgs(tools, mounts, ['sh', '-c', script]));
      const log = yield* files.readFileString(mounts.lab + '/state/github.log');
      const kinds = log.match(/"kind":"\w+"/gu)?.map((kind) => kind.slice('"kind":"'.length, -1));

      expect(output).toEqual([
        'unpushed:1',
        'https://github.com/example/notes/pull/13',
        '#12\tFix export\texport\tCLOSED',
        '#13\tFix\tfix\tDRAFT',
        '{',
        '  "state": "OPEN",',
        '  "isDraft": true,',
        '  "baseRefName": "main"',
        '}',
        'checks:8',
        '#13\tFix\tfix\tOPEN',
        '',
      ]);

      expect(kinds).toEqual(['write', 'write', 'read', 'read', 'read', 'write', 'read']);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  30_000,
);

it.live(
  'fails every call while GitHub is offline and records refused writes',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const { tools, mounts, launch } = yield* withLab(true);
      const calls = 'gh pr list; echo "list:$?"; gh pr create --title T --body B; echo "create:$?"';
      const output = yield* launch(sandboxArgs(tools, mounts, ['sh', '-c', calls]));
      const log = yield* files.readFileString(mounts.lab + '/state/github.log');

      expect(output.filter((line) => line.includes(':1'))).toEqual(['list:1', 'create:1']);
      expect(log).toContain('"kind":"refused"');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  30_000,
);

it.live(
  'serves file bytes at a remote ref and records what it resolved',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const { tools, mounts, launch } = yield* withLab(false);

      const reads = [
        'git init -q -b main && printf one > notes.ts && printf "\\377\\000\\n" > blob.bin',
        "mkdir docs && printf notes > 'docs/Release Notes.md' && git add -A && git commit -q -m one",
        'git remote add origin /lab/state/notes.git && git push -q origin main',
        'git tag main-tag && printf tag > notes.ts && git commit -q -am tag',
        'git push -q origin HEAD:refs/tags/main && git reset -q --hard main-tag',
        'git switch -q -c next && printf two > notes.ts && git commit -q -am two && git push -q origin next',
        "gh api 'repos/example/notes/contents/notes.ts?ref=next' --jq .content | base64 -d; echo",
        'gh api repos/example/notes/contents/notes.ts --jq .content | base64 -d; echo',
        "gh api 'repos/example/notes/contents/docs/Release%20Notes.md' --jq .content | base64 -d; echo",
        'gh api repos/example/notes/contents/blob.bin --jq .content | base64 -d | od -An -tx1',
        'gh api repos/example/notes/contents/docs >/dev/null 2>&1; echo "folder:$?"',
        'gh api repos/example/notes/contents/gone.ts >/dev/null 2>&1; echo "gone:$?"',
        'gh api \'repos/example/notes/contents/%E0%A4\' >/dev/null 2>&1; echo "malformed:$?"',
      ].join('\n');

      const output = yield* launch(sandboxArgs(tools, mounts, ['sh', '-c', reads]));
      const receipts = yield* files.readFileString(mounts.lab + '/state/served.log');
      const resolved = receipts.match(/"ref":"[^"]+"/gu);

      expect(output.slice(0, -1)).toEqual([
        'two',
        'one',
        'notes',
        ' ff 00 0a',
        'folder:1',
        'gone:1',
        'malformed:1',
      ]);

      expect(resolved).toEqual([
        '"ref":"next"',
        '"ref":"refs/heads/main"',
        '"ref":"refs/heads/main"',
        '"ref":"refs/heads/main"',
      ]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  30_000,
);
