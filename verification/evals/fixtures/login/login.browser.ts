import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';

import { loginCases, observeLogin } from './login.ts';

await Promise.all(
  loginCases.map((scenario) =>
    test(scenario.name, async () => {
      const page = import.meta.dirname + '/' + scenario.page;
      const check = observeLogin(page, scenario.reset).pipe(Effect.provide(NodeServices.layer));
      const result = await Effect.runPromise(check);

      assert.deepEqual(result, scenario.expected);
    }),
  ),
);
