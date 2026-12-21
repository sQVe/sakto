import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Result } from 'effect';
import { expect } from 'vitest';

import { reserve } from './install.ts';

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
