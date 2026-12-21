import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { afterEach, beforeEach, expect, vi } from 'vitest';

import { load } from './bundle.ts';
import { configurations } from './run.ts';

// A Git hook exports these, and they would point the temporary repository's commands at this one.
const repositoryVariables = ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_COMMON_DIR'];

beforeEach(() => {
  for (const name of repositoryVariables) {
    vi.stubEnv(name, undefined);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it.effect('refuses a base whose skill matches the worktree before any trial starts', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const root = yield* files.makeTempDirectoryScoped();

    yield* files.makeDirectory(root + '/skills/huh', { recursive: true });
    yield* files.copyFile('skills/huh/SKILL.md', root + '/skills/huh/SKILL.md');

    const commit = 'git init -q && git add -A && git -c user.name=t -c user.email=t@t commit -qm i';
    yield* spawner.string(ChildProcess.make('sh', ['-c', commit], { cwd: root }));

    const { bundle } = yield* load(root, 'worktree', 'huh');
    const settings = { model: 'm', effort: 'e', seconds: 1 };
    const options = { caseId: undefined, without: false, base: 'HEAD', repeat: 1, settings };
    const error = yield* Effect.flip(configurations(root, 'huh', bundle, options));

    expect(error.message).toBe('huh is the same at HEAD as in the worktree. Pick another base.');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
