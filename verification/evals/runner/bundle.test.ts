import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { digest, load } from './bundle.ts';

it('uses stable key ordering even for canonically equivalent Unicode names', () => {
  const first = { é: 1, 'e\u0301': 2 };
  const second = { 'e\u0301': 2, é: 1 };

  expect(digest(first)).toBe(digest(second));
});

it.effect('loads the same bundle from the working tree and from HEAD when nothing changed', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.realPath('.');
    const worktree = yield* load(root, 'worktree', 'huh');
    const committed = yield* load(root, 'HEAD', 'huh');

    expect(Object.keys(worktree.bundle)).toContain('SKILL.md');
    expect(committed.revision).toMatch(/^[0-9a-f]{40}$/u);
    expect(committed.hash).toBe(worktree.hash);
  }).pipe(Effect.provide(NodeServices.layer)),
);
