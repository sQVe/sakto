import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { journeyCases, loadSuite, suitePath } from './suite.ts';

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
    '| :--- | :-----: |',
    '| Late | Pause.  |',
  ].join('\n');

  expect(journeyCases(markdown)).toEqual(['Ready', 'Gap', 'Late']);
});

it('names the suite file of a hyphenated skill in camelCase', () => {
  expect(suitePath('catch-up')).toBe('verification/evals/skills/catchUp.ts');
});

it.effect('refuses a skill name that could leave the suites folder', () =>
  Effect.gen(function* () {
    const failure = yield* loadSuite('/repository', '../secrets').pipe(Effect.flip);

    expect(failure.message).toBe('Invalid skill name: ../secrets');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('refuses a hyphen before a digit, which would share a suite file', () =>
  Effect.gen(function* () {
    const failure = yield* loadSuite('/repository', 'review-2').pipe(Effect.flip);

    expect(failure.message).toBe('Invalid skill name: review-2');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('reports a skill without a runnable suite', () =>
  Effect.gen(function* () {
    const failure = yield* loadSuite('/repository', 'missing').pipe(Effect.flip);

    expect(failure.message).toBe('No runnable suite at verification/evals/skills/missing.ts');
  }).pipe(Effect.provide(NodeServices.layer)),
);

const suiteWith = Effect.fn('suiteWith')(function* (cases: string) {
  const files = yield* FileSystem.FileSystem;
  const root = yield* files.makeTempDirectoryScoped();
  const source = root + '/' + suitePath('note');

  yield* files.makeDirectory(source.slice(0, source.lastIndexOf('/')), { recursive: true });

  yield* files.writeFileString(
    source,
    'export const suite = { skill: "note", cases: ' + cases + ' };',
  );

  return yield* loadSuite(root, 'note').pipe(Effect.flip);
});

it.live('refuses duplicate case IDs and fixture files outside the project', () =>
  Effect.gen(function* () {
    const twice = '[{ id: "A", turns: ["x"], files: {} }, { id: "A", turns: ["y"], files: {} }]';
    const escaping = '[{ id: "A", turns: ["x"], files: { "../out": "" } }]';
    const hooked = '[{ id: "A", turns: ["x"], files: { ".git/hooks/post-commit": "" } }]';
    const failures = yield* Effect.forEach([twice, escaping, hooked], suiteWith);

    expect(failures.map((failure) => failure.message)).toEqual([
      'Duplicate cases: A',
      suitePath('note') + ' must export a valid `suite`',
      suitePath('note') + ' must export a valid `suite`',
    ]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
