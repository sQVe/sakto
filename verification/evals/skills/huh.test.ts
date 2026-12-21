import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { playCase } from '../runner/testing.ts';
import { suite } from './huh.ts';

it.live(
  'seeds both earlier replies of Meaning as a saved session',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const meaning = suite.cases.find((item) => item.id === 'Meaning') ?? suite.cases[0];
      const { mounts } = yield* playCase(meaning);
      const sessions = mounts.profile + '/projects/-project';
      const [session = ''] = yield* files.readDirectory(sessions);
      const history = yield* files.readFileString(sessions + '/' + session);

      expect(history.split('\n')).toHaveLength(2);
      expect(history).toContain("Tests passed. I haven't published the change.");
      expect(history).toContain('Session rehydration may have failed.');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);
