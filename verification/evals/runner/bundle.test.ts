import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { digest, load } from './bundle.ts';
import { isolateGit, repository } from './testing.ts';

isolateGit();

const inspect = {
  'skills/inspect/SKILL.md':
    '---\nname: inspect\ndescription: Check for a note.\n---\n[look](../../playbooks/look.md)',
  'playbooks/look.md': '[note](../principles/note.md)',
  'principles/note.md': 'Read only.',
};

it('uses stable key ordering even for canonically equivalent Unicode names', () => {
  const first = { é: 1, 'e\u0301': 2 };
  const second = { 'e\u0301': 2, é: 1 };

  expect(digest(first)).toBe(digest(second));
});

it.effect('loads the same transitive guidance from the working tree and from HEAD', () =>
  Effect.gen(function* () {
    const root = yield* repository(inspect);
    const worktree = yield* load(root, 'worktree', 'inspect');
    const committed = yield* load(root, 'HEAD', 'inspect');

    expect(worktree.bundle['principles/note.md']).toBe('Read only.');
    expect(committed.revision).toMatch(/^[0-9a-f]{40}$/u);
    expect(committed.hash).toBe(worktree.hash);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect('refuses absolute and symlinked guidance', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* repository(inspect);

    yield* files.writeFileString(root + '/playbooks/look.md', '[note](/look.md)');
    const absolute = yield* Effect.flip(load(root, 'worktree', 'inspect'));
    expect(String(absolute)).toContain('Absolute guidance link');

    yield* files.remove(root + '/playbooks/look.md');
    yield* files.symlink(root + '/principles/note.md', root + '/playbooks/look.md');
    const linked = yield* Effect.flip(load(root, 'worktree', 'inspect'));
    expect(String(linked)).toContain('regular file');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
