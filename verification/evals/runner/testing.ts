import { Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { afterEach, beforeEach, vi } from 'vitest';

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

export const isolateGit = (): void => {
  beforeEach(() => {
    for (const name of repositoryVariables) {
      vi.stubEnv(name, undefined);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });
};

// A temporary repository holding the given files in one commit.
export const repository = Effect.fn('repository')(function* (
  contents: Readonly<Record<string, string>>,
) {
  const files = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* files.realPath(yield* files.makeTempDirectoryScoped());

  for (const [name, text] of Object.entries(contents)) {
    const path = root + '/' + name;

    yield* files.makeDirectory(path.slice(0, path.lastIndexOf('/')), { recursive: true });
    yield* files.writeFileString(path, text);
  }

  const commit = 'git init -q && git add -A && git -c user.name=t -c user.email=t@t commit -qm i';

  yield* spawner.string(ChildProcess.make('sh', ['-c', commit], { cwd: root }));

  return root;
});
