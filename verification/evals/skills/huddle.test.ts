import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import { playCase } from '../runner/testing.ts';
import { suite } from './huddle.ts';

it.live(
  'sets up every huddle case offline with an untouched project',
  () =>
    Effect.gen(function* () {
      const played = yield* Effect.forEach(suite.cases, (item) => playCase(item));
      const changed = played.filter(({ observation }) => observation.changed.length > 0);

      expect(changed).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);
