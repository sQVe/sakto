import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { afterEach, beforeEach, expect, vi } from 'vitest';

import { digest, load } from './bundle.ts';

// A Git hook exports these, and they would point the temporary repository's commands at this one.
const repositoryVariables = [
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_DIR',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_PREFIX',
  'GIT_WORK_TREE',
];

beforeEach(() => {
  for (const name of repositoryVariables) {
    vi.stubEnv(name, undefined);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it('uses stable key ordering even for canonically equivalent Unicode names', () => {
  const first = { é: 1, 'e\u0301': 2 };
  const second = { 'e\u0301': 2, é: 1 };

  expect(digest(first)).toBe(digest(second));
});

it.effect('loads the same bundle from the working tree and from HEAD when nothing changed', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const root = yield* files.makeTempDirectoryScoped();
    const skill = path.join(root, 'skills', 'huh');

    yield* files.makeDirectory(skill, { recursive: true });
    yield* files.copyFile('skills/huh/SKILL.md', path.join(skill, 'SKILL.md'));

    yield* spawner.string(
      ChildProcess.make(
        'sh',
        [
          '-c',
          'git init -q && git add -A && git -c user.name=t -c user.email=t@t commit -q -m init',
        ],
        { cwd: root },
      ),
    );

    const worktree = yield* load(root, 'worktree', 'huh');
    const committed = yield* load(root, 'HEAD', 'huh');

    expect(Object.keys(worktree.bundle)).toContain('SKILL.md');
    expect(committed.revision).toMatch(/^[0-9a-f]{40}$/u);
    expect(committed.hash).toBe(worktree.hash);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
