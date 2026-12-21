import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { journeyRows, loadSuite, suitePath } from './suite.ts';

it('reads every row of the tables headed by Case, keyed by column', () => {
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

  expect(journeyRows(markdown)).toEqual([
    { id: 'Ready', cells: { Case: 'Ready', Request: 'Fix it.' } },
    { id: 'Gap', cells: { Case: '`Gap`', Request: 'Fix it.' } },
    { id: 'Late', cells: { Case: 'Late', Request: 'Pause.' } },
  ]);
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
    const seeded = '[{ id: "A", turns: ["x"], files: {}, github: { pulls: [{}] } }]';
    const failures = yield* Effect.forEach([twice, escaping, hooked, seeded], suiteWith);

    expect(failures.map((failure) => failure.message)).toEqual([
      'Duplicate cases: A',
      suitePath('note') + ' must export a valid `suite`',
      suitePath('note') + ' must export a valid `suite`',
      suitePath('note') + ' must export a valid `suite`',
    ]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
