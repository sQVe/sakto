import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import { journeyCases, loadSuite } from './suite.ts';

it('lists the first cell of every row in tables headed by Case', () => {
  const markdown = [
    '| Case  | Request |',
    '| ----- | ------- |',
    '| Ready | Fix it. |',
    '| `Gap` | Fix it. |',
    '',
    '| Option | Values |',
    '| ------ | ------ |',
    '| --case | all    |',
    '',
    '| Case | Request |',
    '| ---- | ------- |',
    '| Late | Pause.  |',
  ].join('\n');

  expect(journeyCases(markdown)).toEqual(['Ready', 'Gap', 'Late']);
});

it.effect('refuses a skill name that could leave the suites folder', () =>
  Effect.gen(function* () {
    const failure = yield* loadSuite('/repository', '../secrets').pipe(Effect.flip);

    expect(failure.message).toBe('Invalid skill name: ../secrets');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('reports a skill without a runnable suite', () =>
  Effect.gen(function* () {
    const failure = yield* loadSuite('/repository', 'missing').pipe(Effect.flip);

    expect(failure.message).toBe('No runnable suite at verification/evals/skills/missing.ts');
  }).pipe(Effect.provide(NodeServices.layer)),
);
