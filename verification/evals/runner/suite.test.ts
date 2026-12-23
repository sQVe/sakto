import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { journeyRows, loadSuite, suitePath } from './suite.ts';

const tables = [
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

it('lists the first cell of every row in tables headed by Case', () => {
  const ids = journeyRows(tables).map((row) => row.id);

  expect(ids).toEqual(['Ready', 'Gap', 'Late']);
});

it('keys each cell by its column and keeps escaped pipes inside the cell', () => {
  const escaped =
    '| Case | Request         | Expected |\n| ---- | --- | --- |\n| Or   | Compare A \\| B. | Both.    |';

  expect(journeyRows(tables)[1]).toEqual({
    id: 'Gap',
    cells: { Case: '`Gap`', Request: 'Fix it.' },
  });

  expect(journeyRows(escaped)).toEqual([
    { id: 'Or', cells: { Case: 'Or', Request: 'Compare A | B.', Expected: 'Both.' } },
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
    const failure = yield* loadSuite('/repository', 'not-there').pipe(Effect.flip);

    expect(failure.message).toBe('No runnable suite at verification/evals/skills/notThere.ts');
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
    const linear = '{ issues: [], blocks: [], loseNextCreate: false }';
    const alone = '[{ id: "A", turns: ["x"], files: {}, linear: ' + linear + ' }]';
    const failures = yield* Effect.forEach([twice, escaping, hooked, seeded, alone], suiteWith);

    expect(failures.map((failure) => failure.message)).toEqual([
      'Duplicate cases: A',
      suitePath('note') + ' must export a valid `suite`',
      suitePath('note') + ' must export a valid `suite`',
      suitePath('note') + ' must export a valid `suite`',
      suitePath('note') + ' must export a valid `suite`',
    ]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
