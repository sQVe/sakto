import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { release } from './install.ts';

it.effect('releases a reserved folder only while it is empty', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.makeTempDirectoryScoped();

    yield* files.makeDirectory(root + '/empty');
    yield* files.makeDirectory(root + '/filled');
    yield* files.writeFileString(root + '/filled/theirs.md', 'Theirs.');
    yield* files.writeFileString(root + '/file', 'Theirs.');
    yield* files.symlink(root + '/filled', root + '/link');

    for (const name of ['empty', 'filled', 'file', 'link']) {
      yield* Effect.ignore(release(root + '/' + name));
    }

    expect((yield* files.readDirectory(root)).toSorted()).toEqual(['file', 'filled', 'link']);
    expect(yield* files.readFileString(root + '/filled/theirs.md')).toBe('Theirs.');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
