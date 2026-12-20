import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem } from 'effect';

import { loginCases } from './login.ts';

await Promise.all(
  loginCases.map((scenario) =>
    test(scenario.name, async () => {
      const check = Effect.gen(function* () {
        const files = yield* FileSystem.FileSystem;
        const snapshot = yield* files.makeTempDirectoryScoped();
        const page = scenario.files['index.html'];

        if (page === undefined) {
          throw new Error('Missing page');
        }

        yield* files.copyFile(
          import.meta.dirname + '/../fixtures/' + page,
          snapshot + '/index.html',
        );

        return yield* scenario.respond(snapshot);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

      const result = await Effect.runPromise(check);

      assert.deepEqual(result, scenario.expected);
    }),
  ),
);
