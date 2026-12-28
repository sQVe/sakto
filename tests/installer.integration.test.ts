import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { fixture } from './checkout.ts';

it.live(
  'previews then installs every skill independently of the checkout',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files, entry } = yield* fixture();
      const preview = yield* run('--destination', destination, '--dry-run');
      expect(preview.output).toContain('add inspect');
      expect(preview.output).toContain('add plain');
      expect(preview.status).toBe(0);
      expect(yield* files.exists(destination)).toBe(false);

      const result = yield* run('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      yield* files.rename(root, root + '-hidden');
      expect(yield* files.exists(destination + '/plain/SKILL.md')).toBe(true);

      expect(yield* files.readFileString(destination + '/inspect/SKILL.md')).toBe(
        entry.replace('../../', ''),
      );

      expect(yield* files.readFileString(destination + '/inspect/playbooks/look.md')).toBe(
        '[note](note.md)',
      );

      expect(yield* files.readFileString(destination + '/inspect/playbooks/note.md')).toBe(
        'Read only.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'protects other tools and local edits across updates',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.makeDirectory(destination);
      const plain = destination + '/plain';
      const inspect = destination + '/inspect';
      const note = inspect + '/playbooks/note.md';
      const manifest = destination + '/.sakto.json';
      const fyr = root + '/fyr';

      yield* files.symlink(fyr, plain);
      const taken = yield* run('-d', destination);
      expect(taken).toMatchObject({ status: 0, error: '' });
      expect(taken.output).toContain('skipped plain: the folder holds another plain');
      expect(yield* files.readLink(plain)).toBe(fyr);
      yield* files.remove(inspect, { recursive: true });
      yield* files.remove(manifest);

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
      const updated = yield* run('-d', destination);
      expect(updated.output).toContain('update inspect');
      expect(updated.output).toContain('update plain');
      expect(yield* files.exists(note)).toBe(false);
      expect(yield* files.readFileString(inspect + '/extra')).toBe('mine');
      expect(yield* files.readFileString(inspect + '/playbooks/look.md')).toBe('Updated');
      expect(yield* files.readFileString(plain + '/SKILL.md')).toContain('Explain.\n---\nNew.');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'refuses invalid sources and ownership records before writing',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      const guide = root + '/playbooks/look.md';
      yield* files.writeFileString(guide, '[outside](../../secret.md)');
      const escape = yield* run('-d', destination);
      expect(escape.status).toBe(1);
      expect(escape.error).toContain('../../secret.md');
      expect(yield* files.exists(destination)).toBe(false);

      yield* files.remove(guide);
      const missing = yield* run('-d', destination);
      expect(missing.status).toBe(1);
      expect(missing.error).toContain('look.md');
      expect(yield* files.exists(destination)).toBe(false);

      yield* files.makeDirectory(destination);
      const manifest = destination + '/.sakto.json';
      yield* files.writeFileString(manifest, '{}');
      const invalid = yield* run('-d', destination);
      expect(invalid.status).toBe(1);
      expect(invalid.error).toContain(manifest);
      expect(yield* files.readDirectory(destination)).toEqual(['.sakto.json']);
      expect(yield* files.readFileString(manifest)).toBe('{}');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'updates a manifest with a byte order mark against its original bytes',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      const manifest = destination + '/.sakto.json';
      const original = yield* files.readFileString(manifest);
      yield* files.writeFileString(manifest, '\uFEFF' + original);
      const source = root + '/skills/plain/SKILL.md';
      const updated = (yield* files.readFileString(source)) + ' New.';
      yield* files.writeFileString(source, updated);
      const result = yield* run('-d', destination);
      expect(result.status).toBe(0);
      expect(yield* files.readFileString(destination + '/plain/SKILL.md')).toBe(updated);
      expect(yield* files.readFileString(manifest)).not.toBe(original);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'rejects a linked destination before resolving parent segments',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.symlink(root + '/skills', destination);
      const result = yield* run('-d', destination + '/../out');
      expect(result.status).toBe(1);
      expect(result.error).toContain(destination);
      expect(yield* files.exists(root + '/out')).toBe(false);
      expect(yield* files.exists(root + '/../out')).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'discovers skill directories and accepts dotted guidance folders',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.writeFileString(root + '/skills/README.md', 'Notes');
      yield* files.makeDirectory(root + '/playbooks/v1.2');
      yield* files.rename(root + '/playbooks/note.md', root + '/playbooks/v1.2/note.md');
      yield* files.writeFileString(root + '/playbooks/v1.2/note.md', '[look](../look.md)');
      yield* files.writeFileString(root + '/playbooks/look.md', '[note](v1.2/note.md)');
      const result = yield* run('-d', destination);
      expect(result.status).toBe(0);

      expect(yield* files.readFileString(destination + '/inspect/playbooks/v1.2/note.md')).toBe(
        '[look](../look.md)',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'checks linked parents across repeated separators',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.symlink(root + '/skills', destination);
      const result = yield* run('-d', destination + '//../out');
      expect(result.status).toBe(1);
      expect(result.error).toContain(destination);
      expect(yield* files.exists(root + '/out')).toBe(false);
      expect(yield* files.exists(root + '/../out')).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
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
  60_000,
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
  60_000,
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
  60_000,
);

it.live(
  'rejects case aliases across an entire install before any write',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.writeFileString(root + '/playbooks/look.md', '[a](note.md) [b](Note.md)');
      yield* files.writeFileString(root + '/playbooks/note.md', 'leaf');
      yield* files.writeFileString(root + '/playbooks/Note.md', 'leaf');
      const result = yield* run('-d', destination);
      expect(result.status).toBe(1);
      expect(result.error).toContain('Note.md');
      expect(yield* files.exists(destination)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'rejects contradictory ownership before writes',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* fixture();
      const hash = '0'.repeat(64);
      const manifest = destination + '/.sakto.json';
      const record = { 'SKILL.md': hash, 'playbooks/a.md': hash, 'playbooks/a.md/b.md': hash };
      const text = JSON.stringify({ version: 1, skills: { inspect: record } });
      yield* files.makeDirectory(destination);
      yield* files.writeFileString(manifest, text);
      const result = yield* run('-d', destination);
      expect(result.status).toBe(1);
      expect(result.error).toContain(manifest);
      expect(yield* files.readDirectory(destination)).toEqual(['.sakto.json']);
      expect(yield* files.readFileString(manifest)).toBe(text);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'rejects unsupported syntax in a playbook before any write',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();

      yield* files.writeFileString(
        root + '/playbooks/look.md',
        '> <a\n> href="../../secret.md">link</a>',
      );

      const result = yield* run('-d', destination);
      expect(result.status).toBe(1);
      expect(result.error).toContain('playbooks/look.md');
      expect(result.error).toContain('[note](note.md)');
      expect(yield* files.exists(destination)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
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
  'adds new skills, updates changed ones and removes skills the checkout dropped',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);

      yield* files.writeFileString(
        root + '/skills/plain/SKILL.md',
        '---\nname: plain\ndescription: Explain.\n---\nChanged.',
      );

      yield* files.remove(root + '/skills/inspect', { recursive: true });
      yield* addFresh(root);

      const result = yield* run('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      const actions = result.output.trim().split('\n').toSorted();

      expect(actions).toEqual(['add fresh', 'remove inspect', 'update plain']);

      expect((yield* files.readDirectory(destination)).toSorted()).toEqual([
        '.sakto.json',
        'fresh',
        'plain',
      ]);

      expect(yield* files.readFileString(destination + '/plain/SKILL.md')).toContain('Changed.');
      expect(yield* files.readFileString(destination + '/.sakto.json')).not.toContain('inspect');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'removes only unchanged files of a dropped skill',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      const inspect = destination + '/inspect';
      const manifest = destination + '/.sakto.json';
      const note = inspect + '/playbooks/note.md';
      yield* files.remove(root + '/skills/inspect', { recursive: true });
      yield* files.writeFileString(note, 'local');
      const before = yield* files.readFileString(manifest);

      const edited = yield* run('-d', destination);
      expect(edited.status).toBe(1);
      expect(edited.error).toContain(note);
      expect(yield* files.readFileString(note)).toBe('local');
      expect(yield* files.exists(inspect + '/SKILL.md')).toBe(true);
      expect(yield* files.readFileString(manifest)).toBe(before);

      yield* files.remove(note);
      yield* files.writeFileString(inspect + '/playbooks/mine.md', 'mine');
      const removed = yield* run('-d', destination);
      expect(removed).toMatchObject({ status: 0, error: '' });
      expect(removed.output).toContain('remove inspect');
      expect(yield* files.readDirectory(inspect)).toEqual(['playbooks']);
      expect(yield* files.readDirectory(inspect + '/playbooks')).toEqual(['mine.md']);
      expect(yield* files.readFileString(manifest)).not.toContain('inspect');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'previews a removal, then forgets a dropped skill whose folder is already gone',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      const manifest = destination + '/.sakto.json';
      yield* files.remove(root + '/skills/inspect', { recursive: true });
      const before = yield* files.readFileString(manifest);

      const preview = yield* run('-n', '-d', destination);
      expect(preview.output).toContain('remove inspect');
      expect(yield* files.exists(destination + '/inspect/SKILL.md')).toBe(true);
      expect(yield* files.readFileString(manifest)).toBe(before);

      yield* files.remove(destination + '/inspect', { recursive: true });
      const result = yield* run('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('remove inspect');
      expect(yield* files.readFileString(manifest)).not.toContain('inspect');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'removes nothing when the checkout looks incomplete',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      const manifest = destination + '/.sakto.json';
      const before = yield* files.readFileString(manifest);
      yield* files.remove(root + '/skills/inspect/SKILL.md');

      const partial = yield* run('-d', destination);
      expect(partial.status).toBe(1);
      expect(partial.error).toContain('skills/inspect');

      yield* files.remove(root + '/skills', { recursive: true });
      yield* files.makeDirectory(root + '/skills');
      const empty = yield* run('-d', destination);
      expect(empty.status).toBe(1);
      expect(empty.error).toContain('No skills');

      expect(yield* files.readFileString(manifest)).toBe(before);
      expect(yield* files.exists(destination + '/inspect/SKILL.md')).toBe(true);
      expect(yield* files.exists(destination + '/plain/SKILL.md')).toBe(true);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'adds new skills to a folder installed with chosen skills by an earlier sakto',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      const manifest = destination + '/.sakto.json';
      const current = yield* files.readFileString(manifest);

      for (const version of [
        '"version": 1',
        '"version": 2,\n  "all": false',
        '"version": 2,\n  "all": true',
      ]) {
        yield* files.writeFileString(manifest, current.replace('"version": 3', version));
        yield* files.remove(destination + '/fresh', { recursive: true }).pipe(Effect.ignore);
        yield* files.remove(root + '/skills/fresh', { recursive: true }).pipe(Effect.ignore);
        yield* addFresh(root);

        const result = yield* run('-d', destination);
        expect(result).toMatchObject({ status: 0, error: '' });
        expect(result.output).toContain('add fresh');
        expect(yield* files.readFileString(manifest)).toContain('"version": 3');
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'skips a new skill on update when the folder holds another skill of that name',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      yield* addFresh(root);
      yield* files.writeFileString(root + '/playbooks/note.md', 'Updated.');
      yield* files.makeDirectory(destination + '/fresh');
      yield* files.writeFileString(destination + '/fresh/SKILL.md', 'Mine.');

      const result = yield* run('-d', destination);
      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('skipped fresh: the folder holds another fresh');
      expect(yield* files.readFileString(destination + '/fresh/SKILL.md')).toBe('Mine.');

      expect(yield* files.readFileString(destination + '/inspect/playbooks/note.md')).toBe(
        'Updated.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'stops before writing when a newer sakto wrote the manifest',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* fixture();
      const manifest = '{"version": 4, "skills": {}}';
      yield* files.makeDirectory(destination, { recursive: true });
      yield* files.writeFileString(destination + '/.sakto.json', manifest);

      const result = yield* run('-d', destination);
      expect(result.status).not.toBe(0);
      expect(result.error).toContain('A newer sakto wrote');
      expect(yield* files.readFileString(destination + '/.sakto.json')).toBe(manifest);
      expect(yield* files.exists(destination + '/plain')).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'stops before writing when a new skill has an invalid source',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      expect((yield* run('-d', destination)).status).toBe(0);
      yield* files.makeDirectory(root + '/skills/broken');
      yield* files.writeFileString(root + '/skills/broken/SKILL.md', 'No frontmatter.');
      yield* files.writeFileString(root + '/playbooks/note.md', 'Updated.');

      const result = yield* run('-d', destination);
      expect(result.status).toBe(1);
      expect(result.error).toContain('broken');
      expect(yield* files.exists(destination + '/broken')).toBe(false);

      expect(yield* files.readFileString(destination + '/inspect/playbooks/note.md')).toBe(
        'Read only.',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'finishes an interrupted install when it runs again',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      const manifest = destination + '/.sakto.json';
      const plain = destination + '/plain/SKILL.md';
      const look = destination + '/inspect/playbooks/look.md';
      expect((yield* run('-d', destination)).status).toBe(0);
      const before = yield* files.readFileString(manifest);
      const oldPlain = yield* files.readFileString(plain);

      yield* files.writeFileString(root + '/skills/plain/SKILL.md', oldPlain + ' New.');
      yield* files.writeFileString(root + '/playbooks/look.md', 'Updated.');
      yield* addFresh(root);

      // The read-only folder stops the install after it has added the new skill.
      yield* files.chmod(destination + '/plain', 0o555);
      expect((yield* run('-d', destination)).status).toBe(1);
      yield* files.chmod(destination + '/plain', 0o755);
      expect(yield* files.readFileString(manifest)).toBe(before);
      expect(yield* files.readFileString(plain)).toBe(oldPlain);
      expect(yield* files.exists(destination + '/fresh/SKILL.md')).toBe(true);
      expect(yield* files.exists(destination + '/.sakto-tmp')).toBe(false);

      const resumed = yield* run('-d', destination);
      const after: unknown = JSON.parse(yield* files.readFileString(manifest));

      expect(resumed).toMatchObject({ status: 0, error: '' });
      expect(yield* files.readFileString(plain)).toBe(oldPlain + ' New.');
      expect(yield* files.readFileString(look)).toBe('Updated.');
      expect(after).toMatchObject({ skills: { fresh: {}, inspect: {}, plain: {} } });

      // Killed just before the first manifest, with a staged file left behind.
      yield* files.remove(manifest);
      yield* files.makeDirectory(destination + '/.sakto-tmp/plain', { recursive: true });
      const recorded = yield* run('-d', destination);

      expect(recorded.output).not.toContain('skipped');
      expect(recorded.output).toContain('record plain');
      expect(JSON.parse(yield* files.readFileString(manifest))).toEqual(after);

      yield* files.writeFileString(manifest, before);
      yield* files.writeFileString(look, 'Mine.');
      const edited = yield* run('-d', destination);

      expect(edited.status).toBe(1);
      expect(edited.error).toContain(look);
      expect(yield* files.readFileString(look)).toBe('Mine.');

      expect((yield* files.readDirectory(destination)).toSorted()).toEqual([
        '.sakto.json',
        'fresh',
        'inspect',
        'plain',
      ]);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'skips a new skill whose folder holds links or unexpected files and installs the others',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* fixture();
      yield* files.makeDirectory(destination + '/inspect', { recursive: true });
      yield* files.symlink(root + '/playbooks', destination + '/inspect/playbooks');
      const result = yield* run('-d', destination);

      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('skipped inspect: the folder holds another inspect');
      expect(yield* files.exists(destination + '/plain/SKILL.md')).toBe(true);
      expect(yield* files.readDirectory(destination + '/inspect')).toEqual(['playbooks']);

      // The same SKILL.md with a file of its own is still another skill.
      yield* files.remove(destination + '/.sakto.json');
      yield* files.writeFileString(destination + '/plain/notes.md', 'Mine.');
      const extra = yield* run('-d', destination);

      expect(extra.output).toContain('skipped plain: the folder holds another plain');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);
