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

  const sakto = Effect.fn('sakto')(function* (...args: string[]) {
    const command = ChildProcess.make('node', [path.resolve('src/installer/cli.ts'), ...args], {
      cwd: root,
    });

    const handle = yield* spawner.spawn(command);
    const output = yield* Stream.mkString(Stream.decodeText(handle.stdout));
    const error = yield* Stream.mkString(Stream.decodeText(handle.stderr));

    return { output, error, status: yield* handle.exitCode };
  });

  const run = (...args: string[]) => sakto('install', ...args);
  const update = (...args: string[]) => sakto('update', ...args);

  return { run, update, root, destination, files, entry };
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

it.live(
  'keeps boolean skill names positional during previews',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();

      for (const [flag, name] of [
        ['-n', 'false'],
        ['--dry-run', 'off'],
      ] as const) {
        const skill = root + '/skills/' + name;
        yield* files.makeDirectory(skill);

        yield* files.writeFileString(
          skill + '/SKILL.md',
          '---\nname: "' + name + '"\ndescription: Check.\n---\nTest.',
        );

        const result = yield* run('-d', destination, flag, name);
        expect(yield* files.exists(destination)).toBe(false);

        expect(result).toEqual({
          status: 0,
          error: '',
          output: 'Dry run. No files written.\nadd ' + name + '\n',
        });
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'rejects ambiguous ownership before updating any files',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination, 'plain')).status).toBe(0);
      const manifest = destination + '/.sakto.json';
      const target = destination + '/plain/SKILL.md';
      const original = yield* files.readFileString(target);

      const duplicate = (yield* files.readFileString(manifest)).replace(
        '"plain":',
        '"plain": {}, "plain":',
      );

      yield* files.writeFileString(manifest, duplicate);
      yield* files.writeFileString(root + '/skills/plain/SKILL.md', original + ' New.');
      const result = yield* run('-d', destination, 'plain');
      expect(result.status).toBe(1);
      expect(result.error).toContain(manifest);
      expect(yield* files.readFileString(target)).toBe(original);
      expect(yield* files.readFileString(manifest)).toBe(duplicate);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'updates a manifest with a byte order mark against its original bytes',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination, 'plain')).status).toBe(0);
      const manifest = destination + '/.sakto.json';
      const original = yield* files.readFileString(manifest);
      yield* files.writeFileString(manifest, '\uFEFF' + original);
      const source = root + '/skills/plain/SKILL.md';
      const updated = (yield* files.readFileString(source)) + ' New.';
      yield* files.writeFileString(source, updated);
      const result = yield* run('-d', destination, 'plain');
      expect(result.status).toBe(0);
      expect(yield* files.readFileString(destination + '/plain/SKILL.md')).toBe(updated);
      expect(yield* files.readFileString(manifest)).not.toBe(original);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'rejects a linked destination before resolving parent segments',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.symlink(root + '/skills', destination);
      const result = yield* run('-d', destination + '/../out', 'plain');
      expect(result.status).toBe(1);
      expect(result.error).toContain(destination);
      expect(yield* files.exists(root + '/out')).toBe(false);
      expect(yield* files.exists(root + '/../out')).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'discovers skill directories and accepts dotted guidance folders',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.writeFileString(root + '/skills/README.md', 'Notes');
      yield* files.rename(root + '/principles', root + '/playbooks/v1.2');
      yield* files.writeFileString(root + '/playbooks/look.md', '[note](v1.2/note.md)');
      const result = yield* run('-d', destination);
      expect(result.status).toBe(0);

      expect(yield* files.readFileString(destination + '/inspect/playbooks/v1.2/note.md')).toBe(
        'Read only.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'checks linked parents across repeated separators',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.symlink(root + '/skills', destination);
      const result = yield* run('-d', destination + '//../out', 'plain');
      expect(result.status).toBe(1);
      expect(result.error).toContain(destination);
      expect(yield* files.exists(root + '/out')).toBe(false);
      expect(yield* files.exists(root + '/../out')).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'ignores directories without a skill entry during discovery',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.makeDirectory(root + '/skills/_shared');
      yield* files.makeDirectory(root + '/skills/empty');
      const result = yield* run('-d', destination);
      expect(result.status).toBe(0);
      const actions = result.output.trim().split('\n').toSorted();
      expect(actions).toEqual(['add inspect', 'add plain']);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'refuses linked skill directories during discovery',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.symlink(root + '/skills/plain', root + '/skills/alias');
      const result = yield* run('-d', destination);
      expect(result.status).toBe(1);
      expect(result.error).toContain('alias');
      expect(yield* files.exists(destination)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'rejects source paths through missing intermediate directories',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files, entry } = yield* fixture();

      for (const via of ['absent/../playbooks', 'playbooks/missing/..']) {
        yield* files.writeFileString(
          root + '/skills/inspect/SKILL.md',
          entry.replace('playbooks', via),
        );

        const result = yield* run('-d', destination);
        expect(result.status).toBe(1);
        expect(result.error).toContain('look.md');
        expect(yield* files.exists(destination)).toBe(false);
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'rejects case aliases across an entire install before any write',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.writeFileString(root + '/playbooks/look.md', '[a](note.md) [b](Note.md)');
      yield* files.writeFileString(root + '/playbooks/note.md', 'leaf');
      yield* files.writeFileString(root + '/playbooks/Note.md', 'leaf');
      const result = yield* run('-d', destination, 'plain', 'inspect');
      expect(result.status).toBe(1);
      expect(result.error).toContain('Note.md');
      expect(yield* files.exists(destination)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'rejects contradictory ownership for an unselected skill before writes',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* fixture();
      const hash = '0'.repeat(64);
      const manifest = destination + '/.sakto.json';
      const record = { 'SKILL.md': hash, 'playbooks/a.md': hash, 'playbooks/a.md/b.md': hash };
      const text = JSON.stringify({ version: 1, skills: { inspect: record } });
      yield* files.makeDirectory(destination);
      yield* files.writeFileString(manifest, text);
      const result = yield* run('-d', destination, 'plain');
      expect(result.status).toBe(1);
      expect(result.error).toContain(manifest);
      expect(yield* files.readDirectory(destination)).toEqual(['.sakto.json']);
      expect(yield* files.readFileString(manifest)).toBe(text);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'rejects unsupported syntax in a selected playbook before any write',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();

      yield* files.writeFileString(
        root + '/playbooks/look.md',
        '> <a\n> href="../../secret.md">link</a>',
      );

      const result = yield* run('-d', destination, 'plain', 'inspect');
      expect(result.status).toBe(1);
      expect(result.error).toContain('playbooks/look.md');
      expect(result.error).toContain('[note](note.md)');
      expect(yield* files.exists(destination)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

const addFresh = Effect.fn('addFresh')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  yield* files.makeDirectory(root + '/skills/fresh');

  yield* files.writeFileString(
    root + '/skills/fresh/SKILL.md',
    '---\nname: fresh\ndescription: New.\n---\nNew.',
  );
});

it.live(
  'updates only the installed skills that the checkout still has',
  () =>
    Effect.gen(function* () {
      const { run, update, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination, 'inspect', 'plain')).status).toBe(0);

      yield* files.writeFileString(root + '/principles/note.md', 'Updated.');
      yield* files.remove(root + '/skills/plain', { recursive: true });
      yield* addFresh(root);

      const result = yield* update('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('update inspect');
      expect(result.output).toContain('skipped plain: not in this checkout');

      expect(result.output).toContain(
        'skipped fresh: not installed here. Run sakto install -d "' +
          destination +
          '" fresh to add it',
      );

      expect(yield* files.readFileString(destination + '/inspect/principles/note.md')).toBe(
        'Updated.',
      );

      expect(yield* files.exists(destination + '/plain/SKILL.md')).toBe(true);
      expect(yield* files.exists(destination + '/fresh')).toBe(false);

      expect(yield* files.readFileString(destination + '/.sakto.json')).toContain('"plain"');
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'adds new skills on update to a folder that installed every skill',
  () =>
    Effect.gen(function* () {
      const { run, update, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);

      yield* files.writeFileString(
        root + '/skills/plain/SKILL.md',
        '---\nname: plain\ndescription: Explain.\n---\nChanged.',
      );

      expect((yield* run('-d', destination, 'plain')).output).toContain('update plain');
      yield* addFresh(root);

      const result = yield* update('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('add fresh');
      expect(result.output).not.toContain('not installed here');
      expect(yield* files.exists(destination + '/fresh/SKILL.md')).toBe(true);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'adds new skills on update once a complete subset installs every skill',
  () =>
    Effect.gen(function* () {
      const { run, update, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination, 'inspect', 'plain')).status).toBe(0);
      const manifest = yield* files.readFileString(destination + '/.sakto.json');

      const result = yield* run('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('follow every skill');
      expect(yield* files.readFileString(destination + '/.sakto.json')).not.toBe(manifest);
      yield* addFresh(root);

      expect((yield* update('-d', destination)).output).toContain('add fresh');
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'skips a new skill on update when the folder holds another skill of that name',
  () =>
    Effect.gen(function* () {
      const { run, update, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      yield* addFresh(root);
      yield* files.writeFileString(root + '/principles/note.md', 'Updated.');
      yield* files.makeDirectory(destination + '/fresh');
      yield* files.writeFileString(destination + '/fresh/SKILL.md', 'Mine.');

      const result = yield* update('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('skipped fresh: the folder holds another fresh');
      expect(yield* files.readFileString(destination + '/fresh/SKILL.md')).toBe('Mine.');

      expect(yield* files.readFileString(destination + '/inspect/principles/note.md')).toBe(
        'Updated.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'stops before writing when a newer sakto wrote the manifest',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* fixture();
      const manifest = '{"version": 3, "skills": {}}';
      yield* files.makeDirectory(destination, { recursive: true });
      yield* files.writeFileString(destination + '/.sakto.json', manifest);

      const result = yield* run('-d', destination);
      expect(result.status).not.toBe(0);
      expect(result.error).toContain('A newer sakto wrote');
      expect(yield* files.readFileString(destination + '/.sakto.json')).toBe(manifest);
      expect(yield* files.exists(destination + '/plain')).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'skips an invalid new skill on update and still updates the others',
  () =>
    Effect.gen(function* () {
      const { run, update, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      yield* files.makeDirectory(root + '/skills/broken');
      yield* files.writeFileString(root + '/skills/broken/SKILL.md', 'No frontmatter.');
      yield* files.writeFileString(root + '/principles/note.md', 'Updated.');

      const result = yield* update('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('skipped broken: its source in this checkout is invalid');
      expect(yield* files.exists(destination + '/broken')).toBe(false);

      expect(yield* files.readFileString(destination + '/inspect/principles/note.md')).toBe(
        'Updated.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);
