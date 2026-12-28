import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import { fixture } from './checkout.ts';

const optionalFixture = Effect.fn('optionalFixture')(function* () {
  const checkout = yield* fixture();
  const { files, root } = checkout;

  yield* files.makeDirectory(root + '/skills/tickets');

  yield* files.writeFileString(
    root + '/skills/tickets/SKILL.md',
    '---\nname: tickets\ndescription: File tickets.\n---\nFile.',
  );

  return checkout;
});

it.live(
  'installs an optional skill only on request, keeps it, and removes it on request',
  () =>
    Effect.gen(function* () {
      const { run, root, destination, files } = yield* optionalFixture();
      const tickets = destination + '/tickets/SKILL.md';
      const plain = yield* run('-d', destination);

      expect(plain).toMatchObject({ status: 0, error: '' });
      expect(plain.output).toContain('optional tickets: add it with --with tickets');
      expect(yield* files.exists(destination + '/plain/SKILL.md')).toBe(true);
      expect(yield* files.exists(tickets)).toBe(false);

      expect((yield* run('-d', destination, '--with', 'tickets')).output).toContain('add tickets');

      yield* files.writeFileString(
        root + '/skills/tickets/SKILL.md',
        '---\nname: tickets\ndescription: File tickets.\n---\nUpdated.',
      );

      expect((yield* run('-d', destination)).output).toContain('update tickets');
      expect(yield* files.readFileString(tickets)).toContain('Updated.');

      const removed = yield* run('-d', destination, '--without', 'tickets');

      expect(removed).toMatchObject({ status: 0, error: '' });
      expect(removed.output).toContain('remove tickets');
      expect(yield* files.exists(destination + '/tickets')).toBe(false);
      expect((yield* run('-d', destination)).output).toContain('optional tickets');
      expect(yield* files.exists(tickets)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'keeps an edited optional skill when asked to remove it',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* optionalFixture();
      const tickets = destination + '/tickets/SKILL.md';

      yield* run('-d', destination, '--with', 'tickets');
      yield* files.writeFileString(tickets, 'Mine.');
      const result = yield* run('-d', destination, '--without', 'tickets');

      expect(result.status).toBe(1);
      expect(result.error).toContain(tickets);
      expect(yield* files.readFileString(tickets)).toBe('Mine.');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'leaves a folder of the same name alone unless the optional skill is requested',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* optionalFixture();
      const tickets = destination + '/tickets/SKILL.md';

      yield* files.makeDirectory(destination + '/tickets', { recursive: true });
      yield* files.writeFileString(tickets, 'Theirs.');

      expect((yield* run('-d', destination)).output).toContain('optional tickets');
      expect((yield* run('-d', destination, '--without', 'tickets')).status).toBe(0);

      expect((yield* run('-d', destination, '--with', 'tickets')).output).toContain(
        'skipped tickets',
      );

      expect(yield* files.readFileString(tickets)).toBe('Theirs.');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'refuses skills that are not optional and contradictory requests',
  () =>
    Effect.gen(function* () {
      const { run, destination, files } = yield* optionalFixture();
      const required = yield* run('-d', destination, '--without', 'plain');

      expect(required.status).toBe(1);
      expect(required.error).toContain('tickets');

      const both = yield* run('-d', destination, '--with', 'tickets', '--without', 'tickets');

      expect(both.status).toBe(1);
      expect(both.error).toContain('Choose --with or --without for tickets');
      expect(yield* files.exists(destination)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'installs for every agent it finds, and the check accepts a missing optional skill',
  () =>
    Effect.gen(function* () {
      const { run, sakto, home, files } = yield* optionalFixture();
      const real = home + '/dotfiles/claude';

      yield* files.makeDirectory(real + '/projects', { recursive: true });
      yield* files.symlink(real, home + '/.claude');
      yield* files.makeDirectory(home + '/.codex');
      yield* files.writeFileString(home + '/.codex/config.toml', '');
      yield* files.makeDirectory(home + '/.claude-notes');

      const preview = yield* run('--dry-run');

      expect(preview.output).toContain('~/.agents/skills');
      expect(yield* files.exists(home + '/.agents')).toBe(false);
      expect(yield* run()).toMatchObject({ status: 0, error: '' });
      expect(yield* files.exists(real + '/skills/plain/SKILL.md')).toBe(true);
      expect(yield* files.exists(home + '/.agents/skills/plain/SKILL.md')).toBe(true);
      expect(yield* files.exists(home + '/.claude-notes/skills')).toBe(false);

      const checked = yield* sakto('check');

      expect(checked.status).toBe(0);

      expect(checked.output).toContain(
        'ok: 2 skills match\n  optional: tickets is not installed (add it with pnpm sakto install --with tickets)',
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'installs for the other agents when one folder has a conflict',
  () =>
    Effect.gen(function* () {
      const { run, home, files } = yield* optionalFixture();
      const edited = home + '/.claude/skills/plain/SKILL.md';

      yield* run('-d', home + '/.claude/skills');
      yield* files.writeFileString(edited, 'Mine.');
      yield* files.makeDirectory(home + '/.claude_work/projects', { recursive: true });
      const result = yield* run();

      expect(result.status).toBe(1);
      expect(result.output).toContain(edited);
      expect(yield* files.readFileString(edited)).toBe('Mine.');
      expect(yield* files.exists(home + '/.claude_work/skills/plain/SKILL.md')).toBe(true);
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);

it.live(
  'asks for a folder when it finds no agent',
  () =>
    Effect.gen(function* () {
      const { run, home, files } = yield* fixture();

      yield* files.makeDirectory(home);
      const result = yield* run();

      expect(result.status).toBe(1);
      expect(result.error).toContain('No agent profiles in ' + home);
      expect(result.error).toContain('-d <folder>');
    }).pipe(Effect.provide(NodeServices.layer)),
  60_000,
);
