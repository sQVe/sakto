import { Effect, FileSystem, Path, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

// Lets Vitest's `--changed` see files this module reads or starts without importing them.
import.meta.glob('../src/installer/cli.ts');
import.meta.glob('../src/installer/skillFolders.txt', { query: '?raw' });

export const fixture = Effect.fn('fixture')(function* () {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* files.realPath(yield* files.makeTempDirectoryScoped());
  const root = directory + '/checkout';
  const destination = directory + '/my skills';
  const home = directory + '/home';

  for (const name of ['skills/inspect', 'skills/plain', 'playbooks']) {
    yield* files.makeDirectory(root + '/' + name, { recursive: true });
  }

  const entry =
    '---\nname: inspect\ndescription: Check notes.\n---\n[look](../../playbooks/look.md)';

  yield* files.writeFileString(root + '/skills/inspect/SKILL.md', entry);

  yield* files.writeFileString(
    root + '/skills/plain/SKILL.md',
    '---\nname: plain\ndescription: Explain.\n---\nExplain.',
  );

  yield* files.writeFileString(root + '/playbooks/look.md', '[note](note.md)');
  yield* files.writeFileString(root + '/playbooks/note.md', 'Read only.');

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const sakto = Effect.fn('sakto')(function* (...args: string[]) {
    const command = ChildProcess.make('node', [path.resolve('src/installer/cli.ts'), ...args], {
      cwd: root,
      env: { HOME: home, GIT_DIR: undefined },
      extendEnv: true,
    });

    const handle = yield* spawner.spawn(command);
    const output = yield* Stream.mkString(Stream.decodeText(handle.stdout));
    const error = yield* Stream.mkString(Stream.decodeText(handle.stderr));

    return { output, error, status: yield* handle.exitCode };
  });

  const run = (...args: string[]) => sakto('install', ...args);

  return { run, sakto, home, root, destination, files, entry };
});
