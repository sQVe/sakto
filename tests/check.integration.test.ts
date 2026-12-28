import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { fixture } from './checkout.ts';

const snapshot = Effect.fn('snapshot')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const contents = new Map<string, string>();

  for (const name of yield* files.readDirectory(directory, { recursive: true })) {
    const { type } = yield* files.stat(directory + '/' + name);
    const text = type === 'File' ? yield* files.readFileString(directory + '/' + name) : type;

    contents.set(name, text);
  }

  return contents;
});

it.live(
  'passes when every profile matches the checkout, and writes nothing',
  () =>
    Effect.gen(function* () {
      const { run, sakto, home, files } = yield* fixture();
      yield* files.makeDirectory(home + '/.claude/projects', { recursive: true });
      yield* files.makeDirectory(home + '/.claude-notes', { recursive: true });
      yield* files.writeFileString(home + '/.claude.json', '{}');
      yield* files.makeDirectory(home + '/.codex', { recursive: true });
      yield* files.writeFileString(home + '/.codex/config.toml', '');
      yield* files.makeDirectory(home + '/.codex_work', { recursive: true });
      yield* files.writeFileString(home + '/.codex_work/installation_id', 'id');
      yield* run('-d', home + '/.claude/skills');
      yield* run('-d', home + '/.agents/skills');
      const before = yield* snapshot(home);

      const result = yield* sakto('check');

      expect(result).toMatchObject({ status: 0, error: '' });

      expect(result.output).toBe(
        '~/.agents/skills, used by ~/.codex, ~/.codex_work\n  ok: 2 skills match\n' +
          '~/.claude/skills\n  ok: 2 skills match\n',
      );

      expect(yield* snapshot(home)).toEqual(before);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'reports every problem in every folder, with fixes that work',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      const claude = home + '/.claude/skills';
      const work = home + '/.claude_work/skills';
      const gemini = home + '/.gemini/config/skills';

      yield* run('-d', claude);
      yield* run('-d', work);
      yield* files.makeDirectory(gemini, { recursive: true });
      yield* files.writeFileString(claude + '/inspect/playbooks/look.md', 'Mine.');
      yield* files.remove(claude + '/inspect/playbooks/note.md');
      yield* files.writeFileString(root + '/playbooks/note.md', 'Updated.');
      yield* files.makeDirectory(root + '/skills/fresh');

      yield* files.writeFileString(
        root + '/skills/fresh/SKILL.md',
        '---\nname: fresh\ndescription: New.\n---\nNew.',
      );

      yield* files.makeDirectory(work + '/fresh');
      const result = yield* sakto('check');

      expect(result.status).toBe(1);

      expect(result.output).toContain(
        `~/.claude/skills
  problem: changed: inspect (playbooks/look.md, playbooks/note.md)
    fix: move ${claude}/inspect away and delete its entry in ${claude}/.sakto.json
    after the install, put back your own files that sakto does not have
  problem: missing: fresh
  after resolving the lines above, run from an up-to-date main: pnpm sakto install -d ${claude}
~/.claude_work/skills
  problem: different in this checkout: inspect
  fix: run from an up-to-date main: pnpm sakto install -d ${work}
  skipped: fresh (the folder holds another fresh)
~/.gemini/config/skills
  problem: missing: fresh, inspect, plain
  fix: run from an up-to-date main: pnpm sakto install -d ${gemini}
`,
      );

      const manifest = claude + '/.sakto.json';
      const record = yield* files.readFileString(manifest);
      const entry = /    "inspect": \{[^}]*\},?\n/u;
      yield* files.writeFileString(manifest, record.replace(entry, ''));
      yield* files.rename(claude + '/inspect', home + '/moved');

      for (const folder of [claude, work, gemini]) {
        expect((yield* run('-d', folder)).status).toBe(0);
      }

      const repaired = yield* sakto('check');

      expect(repaired.status).toBe(0);
      expect(repaired.output).toContain('ok: 2 skills match\n  skipped: fresh');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'keeps files the user added when a dropped skill was edited',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      const inspect = home + '/.claude/skills/inspect';
      yield* run('-d', home + '/.claude/skills');
      yield* files.writeFileString(inspect + '/SKILL.md', 'Edited.');
      yield* files.writeFileString(inspect + '/mine.md', 'Mine.');
      yield* files.remove(root + '/skills/inspect', { recursive: true });

      expect((yield* sakto('check')).output).toContain('fix: move away ' + inspect + '/SKILL.md\n');

      yield* files.remove(inspect + '/SKILL.md');
      expect((yield* run('-d', home + '/.claude/skills')).status).toBe(0);
      expect((yield* sakto('check')).status).toBe(0);
      expect(yield* files.readDirectory(inspect)).toEqual(['mine.md']);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'refuses a sparse checkout, whose absent skills would look dropped',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      yield* run('-d', home + '/.claude/skills');
      yield* files.remove(root + '/skills/inspect', { recursive: true });
      yield* files.makeDirectory(root + '/.git/objects', { recursive: true });
      yield* files.makeDirectory(root + '/.git/refs');
      yield* files.writeFileString(root + '/.git/HEAD', 'ref: refs/heads/main\n');
      yield* files.writeFileString(root + '/.git/config', '[core]\n\tsparseCheckout = true\n');
      const result = yield* sakto('check');

      expect(result).toMatchObject({ status: 1, output: '' });
      expect(result.error).toContain('not sparse');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'reports what it could not verify, and still checks the other folders',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      yield* run('-d', home + '/.claude/skills');
      yield* files.makeDirectory(home + '/.claude_new/skills/.sakto.json', { recursive: true });
      yield* files.symlink(home + '/.claude_loop', home + '/.claude_loop');
      const nested = home + '/.claude_nested/skills/inspect/playbooks';
      yield* run('-d', home + '/.claude_nested/skills');
      yield* files.rename(nested, home + '/elsewhere');
      yield* files.symlink(home + '/elsewhere', nested);
      yield* files.remove(root + '/skills/plain', { recursive: true });
      const result = yield* sakto('check');

      expect(result.status).toBe(1);

      expect(result.output).toContain(
        '~/.claude/skills\n  problem: no longer in this checkout: plain',
      );

      expect(result.output).toContain('~/.claude_loop/skills\n  could not verify: ');
      expect(result.output).toContain('~/.claude_nested/skills\n  could not verify: inspect: ');
      expect(result.output).toContain('~/.claude_new/skills\n  could not verify: ');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'names the real folder for a linked profile, where the install works',
  () =>
    Effect.gen(function* () {
      const { run, sakto, home, files } = yield* fixture();
      const real = home + '/dotfiles/my claude';
      yield* files.makeDirectory(real + '/projects', { recursive: true });
      yield* files.symlink(real, home + '/.claude');

      expect((yield* sakto('check')).output).toContain(
        "main: pnpm sakto install -d '" + real + "/skills'",
      );

      expect((yield* run('-d', real + '/skills')).status).toBe(0);
      expect((yield* sakto('check')).status).toBe(0);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'fails when it finds no agent profile',
  () =>
    Effect.gen(function* () {
      const { sakto, home, files } = yield* fixture();
      yield* files.makeDirectory(home);
      const result = yield* sakto('check');

      expect(result.status).toBe(1);
      expect(result.error).toContain('No agent profiles in ' + home);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);
