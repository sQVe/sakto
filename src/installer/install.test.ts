import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Result } from 'effect';
import { expect } from 'vitest';

import { release, reserve } from './install.ts';

it.effect('reserves new skill folders and releases them when one is already taken', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const destination = (yield* files.makeTempDirectoryScoped()) + '/skills';

    yield* reserve(destination, [destination + '/first', destination + '/second']);

    expect(yield* files.readDirectory(destination)).toEqual(
      expect.arrayContaining(['first', 'second']),
    );

    yield* files.makeDirectory(destination + '/taken');
    yield* files.writeFileString(destination + '/taken/SKILL.md', 'Mine.');

    const result = yield* Effect.result(
      reserve(destination, [destination + '/third', destination + '/taken']),
    );

    expect(Result.isFailure(result)).toBe(true);
    expect(yield* files.exists(destination + '/third')).toBe(false);
    expect(yield* files.readFileString(destination + '/taken/SKILL.md')).toBe('Mine.');
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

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
