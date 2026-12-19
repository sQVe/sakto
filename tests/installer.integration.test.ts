import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Path, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

const fixture = Effect.fn('fixture')(function* () {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* files.makeTempDirectoryScoped();
  const root = directory + '/checkout';
  const destination = directory + '/my skills';

  for (const name of ['skills/inspect', 'skills/plain', 'playbooks', 'principles']) {
    yield* files.makeDirectory(root + '/' + name, { recursive: true });
  }

  const entry =
    '---\nname: inspect\ndescription: Check notes.\n---\n[look](../../playbooks/look.md)';

  yield* files.writeFileString(root + '/skills/inspect/SKILL.md', entry);

  yield* files.writeFileString(
    root + '/skills/plain/SKILL.md',
    '---\nname: plain\ndescription: Explain.\n---\nExplain.',
  );

  yield* files.writeFileString(root + '/playbooks/look.md', '[note](../principles/note.md)');
  yield* files.writeFileString(root + '/principles/note.md', 'Read only.');

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const run = Effect.fn('run')(function* (...args: string[]) {
    const command = ChildProcess.make(
      'node',
      [path.resolve('src/installer/cli.ts'), 'install', ...args],
      { cwd: root },
    );

    const handle = yield* spawner.spawn(command);
    const output = yield* Stream.mkString(Stream.decodeText(handle.stdout));
    const error = yield* Stream.mkString(Stream.decodeText(handle.stderr));

    return { output, error, status: yield* handle.exitCode };
  });

  return { run, root, destination, files, entry };
});

it.live(
  'previews then installs only selected guidance independently of the checkout',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files, entry } = yield* fixture();
      const preview = yield* run('--destination', destination, '--dry-run', 'inspect');
      expect(preview.output).toContain('add inspect');
      expect(preview.status).toBe(0);
      expect(yield* files.exists(destination)).toBe(false);

      const result = yield* run('-d', destination, 'inspect');
      expect(result).toMatchObject({ status: 0, error: '' });
      yield* files.rename(root, root + '-hidden');
      expect(yield* files.exists(destination + '/plain')).toBe(false);

      expect(yield* files.readFileString(destination + '/inspect/SKILL.md')).toBe(
        entry.replace('../../', ''),
      );

      expect(yield* files.readFileString(destination + '/inspect/playbooks/look.md')).toBe(
        '[note](../principles/note.md)',
      );

      expect(yield* files.readFileString(destination + '/inspect/principles/note.md')).toBe(
        'Read only.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'protects the entire selection across updates and ownership conflicts',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.makeDirectory(destination);
      const plain = destination + '/plain';
      const inspect = destination + '/inspect';
      const note = inspect + '/principles/note.md';
      const manifest = destination + '/.sakto.json';
      const fyr = root + '/fyr';

      yield* files.symlink(fyr, plain);
      const conflict = yield* run('-d', destination);
      expect(conflict.status).toBe(1);
      expect(conflict.error).toContain(plain);
      expect(yield* files.readLink(plain)).toBe(fyr);
      expect(yield* files.readDirectory(destination)).toEqual(['plain']);

      yield* files.remove(plain);
      expect((yield* run('-d', destination)).status).toBe(0);
      const before = yield* files.readFileString(manifest);
      const repeated = yield* run('-n', '-d', destination);
      expect(repeated.output).toContain('unchanged inspect');
      yield* files.writeFileString(note, 'local');

      yield* files.writeFileString(
        root + '/skills/plain/SKILL.md',
        '---\nname: plain\ndescription: Explain.\n---\nNew.',
      );

      const edited = yield* run('-d', destination);
      expect(edited.status).toBe(1);
      expect(edited.error).toContain(note);
      expect(yield* files.readFileString(note)).toBe('local');
      expect(yield* files.readFileString(manifest)).toBe(before);
      expect(yield* files.readFileString(plain + '/SKILL.md')).toContain('Explain.\n---\nExplain.');

      yield* files.writeFileString(note, 'Read only.');
      yield* files.writeFileString(inspect + '/extra', 'mine');
      yield* files.writeFileString(root + '/playbooks/look.md', 'Updated');
      const updated = yield* run('-d', destination, 'inspect');
      expect(updated.output).toContain('update inspect');
      expect(yield* files.exists(note)).toBe(false);
      expect(yield* files.readFileString(inspect + '/extra')).toBe('mine');
      expect(yield* files.readFileString(inspect + '/playbooks/look.md')).toBe('Updated');
      expect(yield* files.readFileString(plain + '/SKILL.md')).toContain('Explain.\n---\nExplain.');
    }).pipe(Effect.provide(NodeServices.layer)),
  40000,
);

it.live(
  'refuses invalid sources and ownership records before writing',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      const guide = root + '/playbooks/look.md';
      yield* files.writeFileString(guide, '[outside](../../secret.md)');
      const escape = yield* run('-d', destination, 'plain', 'inspect');
      expect(escape.status).toBe(1);
      expect(escape.error).toContain('../../secret.md');
      expect(yield* files.exists(destination)).toBe(false);

      yield* files.remove(guide);
      const missing = yield* run('-d', destination, 'plain', 'inspect');
      expect(missing.status).toBe(1);
      expect(missing.error).toContain('look.md');
      expect(yield* files.exists(destination)).toBe(false);

      yield* files.makeDirectory(destination);
      const manifest = destination + '/.sakto.json';
      yield* files.writeFileString(manifest, '{}');
      const invalid = yield* run('-d', destination, 'plain');
      expect(invalid.status).toBe(1);
      expect(invalid.error).toContain(manifest);
      expect(yield* files.readDirectory(destination)).toEqual(['.sakto.json']);
      expect(yield* files.readFileString(manifest)).toBe('{}');
    }).pipe(Effect.provide(NodeServices.layer)),
  30000,
);
