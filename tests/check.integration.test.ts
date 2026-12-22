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

const shownDescriptions = '[features]\nomit_skill_descriptions = false\n';

it.live(
  'passes when every profile matches the checkout, and writes nothing',
  () =>
    Effect.gen(function* () {
      const { run, sakto, home, files } = yield* fixture();
      yield* files.makeDirectory(home + '/.claude/projects', { recursive: true });
      yield* files.makeDirectory(home + '/.claude-notes', { recursive: true });
      yield* files.writeFileString(home + '/.claude.json', '{}');
      yield* files.makeDirectory(home + '/.codex_work', { recursive: true });
      yield* files.writeFileString(home + '/.codex_work/config.toml', shownDescriptions);
      yield* run('-d', home + '/.claude/skills');
      yield* run('-d', home + '/.agents/skills');
      const before = yield* snapshot(home);

      const result = yield* sakto('check');

      expect(result).toMatchObject({ status: 0, error: '' });
      expect(result.output).toContain('~/.claude (Claude Code)\n  ok: 2 skills match');
      expect(result.output).toContain('~/.agents (shared)\n  ok: 2 skills match');
      expect(result.output).toContain('~/.codex_work (Codex)\n  ok: uses the skills in ~/.agents');
      expect(result.output).not.toContain('.claude-notes');
      expect(yield* snapshot(home)).toEqual(before);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'reports every problem in every profile, with fixes that work',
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
      yield* files.remove(claude + '/inspect/principles/note.md');
      yield* files.remove(claude + '/plain', { recursive: true });
      yield* files.writeFileString(root + '/principles/note.md', 'Updated.');
      yield* files.makeDirectory(root + '/skills/fresh');

      yield* files.writeFileString(
        root + '/skills/fresh/SKILL.md',
        '---\nname: fresh\ndescription: New.\n---\nNew.',
      );

      yield* files.makeDirectory(work + '/fresh');

      const result = yield* sakto('check');

      expect(result.status).toBe(1);
      const sections = result.output.split('\n\n');
      const section = (name: string) => sections.find((text) => text.startsWith(name)) ?? '';

      expect(section('~/.claude (')).toContain(
        'changed, and different in this checkout: inspect (edited playbooks/look.md, missing principles/note.md)',
      );

      expect(section('~/.claude (')).toContain('changed: plain (missing folder)');

      expect(section('~/.claude (')).toContain(
        'missing: fresh\n    fix: resolve the lines above, then run pnpm sakto install -d ' +
          claude,
      );

      expect(section('~/.claude_work (')).toContain('different in this checkout: inspect');
      expect(section('~/.claude_work (')).toContain('blocked: fresh');
      expect(section('~/.gemini/config (')).toContain('not installed');
      expect(section('~/.gemini/config (')).toContain('pnpm sakto install -d ' + gemini);

      const manifest = claude + '/.sakto.json';
      yield* files.writeFileString(manifest, '{"version": 3, "skills": {}}');
      yield* files.remove(claude + '/inspect', { recursive: true });
      yield* files.remove(work + '/fresh', { recursive: true });

      for (const folder of [claude, work, gemini]) {
        expect((yield* run('-d', folder)).status).toBe(0);
      }

      expect((yield* sakto('check')).status).toBe(0);
    }).pipe(Effect.provide(NodeServices.layer)),
  30000,
);

it.live(
  'reports what it could not verify apart from problems, and still checks the other profiles',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      yield* run('-d', home + '/.claude/skills');
      yield* files.makeDirectory(home + '/.claude_new/skills', { recursive: true });

      yield* files.writeFileString(
        home + '/.claude_new/skills/.sakto.json',
        '{"version": 4, "skills": {}}',
      );

      const locked = home + '/.claude_locked/skills';
      yield* run('-d', locked);
      yield* files.chmod(locked, 0o000);
      yield* files.remove(root + '/skills/inspect', { recursive: true });
      const result = yield* sakto('check');
      yield* files.chmod(locked, 0o755);

      expect(result.status).toBe(1);
      expect(result.output).toContain('problem: no longer in this checkout: inspect');
      expect(result.output).toContain('could not verify: A newer sakto wrote');
      expect(result.error).toContain('1 problem, 2 could not be verified');
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'checks a linked skill folder at its real path',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      const real = home + '/dotfiles/my skills';
      yield* run('-d', real);
      yield* files.makeDirectory(home + '/.claude');
      yield* files.symlink(real, home + '/.claude/skills');
      yield* files.writeFileString(root + '/principles/note.md', 'Updated.');
      const result = yield* sakto('check');

      expect(result.output).toContain('different in this checkout: inspect');
      expect(result.output).toContain("pnpm sakto install -d '" + real + "'");
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'suggests an install that works for a linked profile without sakto, and names taken folders',
  () =>
    Effect.gen(function* () {
      const { run, sakto, home, files } = yield* fixture();
      const real = home + '/dotfiles/claude';
      yield* files.makeDirectory(real + '/projects', { recursive: true });
      yield* files.symlink(real, home + '/.claude');
      const absent = yield* sakto('check');

      expect(absent.output).toContain('problem: not installed');
      expect(absent.output).toContain('pnpm sakto install -d ' + real + '/skills');

      yield* files.makeDirectory(real + '/skills/plain', { recursive: true });
      yield* files.makeDirectory(real + '/skills/inspect', { recursive: true });
      const taken = yield* sakto('check');

      expect(taken.output).toContain('blocked: inspect');
      expect(taken.output).toContain('blocked: plain');
      expect(taken.output).toContain('away, then run pnpm sakto install -d ' + real + '/skills');

      yield* files.remove(real + '/skills', { recursive: true });
      expect((yield* run('-d', real + '/skills')).status).toBe(0);
      expect((yield* sakto('check')).status).toBe(0);
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
);

it.live(
  'asks to resolve a skill it cannot verify before running the install it would stop',
  () =>
    Effect.gen(function* () {
      const { run, sakto, root, home, files } = yield* fixture();
      const skills = home + '/.claude/skills';
      yield* run('-d', skills);
      yield* files.rename(skills + '/inspect/playbooks', home + '/elsewhere');
      yield* files.symlink(home + '/elsewhere', skills + '/inspect/playbooks');

      yield* files.writeFileString(
        root + '/skills/plain/SKILL.md',
        '---\nname: plain\ndescription: Explain.\n---\nNew.',
      );

      const { output } = yield* sakto('check');

      expect(output).toMatch(
        /could not verify: inspect: .*\n.*in this checkout: plain\n.*resolve the lines above, then/u,
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  20000,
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
  20000,
);
