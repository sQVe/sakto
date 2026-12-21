import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import { load } from './bundle.ts';
import { configurations } from './run.ts';
import { isolateGit, repository } from './testing.ts';

isolateGit();

it.effect('refuses a base whose skill matches the worktree before any trial starts', () =>
  Effect.gen(function* () {
    const root = yield* repository({
      'skills/huh/SKILL.md': '---\nname: huh\ndescription: Restate the last reply.\n---\nRestate.',
    });

    const { bundle } = yield* load(root, 'worktree', 'huh');
    const settings = { model: 'm', effort: 'e', seconds: 1 };
    const options = { caseId: undefined, without: false, base: 'HEAD', repeat: 1, settings };
    const error = yield* Effect.flip(configurations(root, 'huh', bundle, options));

    expect(error.message).toBe('huh is the same at HEAD as in the worktree. Pick another base.');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
