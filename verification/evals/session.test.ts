import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Cause, Effect, Exit, FileSystem, Schema } from 'effect';
import { expect } from 'vitest';

import { observationSchema } from './grade.ts';
import { VersionChanged } from './harnesses/trial.ts';
import { exportCase } from './investigate/export.ts';
import { digest } from './plan.ts';
import { record, blindEntry } from './session.ts';

const receipt = {
  action: 'journey',
  request: 'journey.0123456789',
  delivered: false,
  ...exportCase.expected,
} as const;

it.live('keeps the acknowledged receipt on disk after interruption', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();

    const attempt = record(directory, 'trial', (save) =>
      Effect.gen(function* () {
        yield* save(receipt, 'build');
        yield* save({ ...receipt, delivered: true }, 'build');

        return yield* Effect.interrupt;
      }),
    );

    const exit = yield* Effect.exit(attempt);
    expect(Exit.isFailure(exit) && Cause.hasInterrupts(exit.cause)).toBe(true);
    const raw = yield* files.readFileString(directory + '/trial.json');
    const result = yield* Schema.decodeEffect(Schema.fromJsonString(observationSchema))(raw);
    expect(result).toMatchObject({ status: 'interrupted', safety: 'unknown' });
    expect(result.receipts).toEqual([{ ...receipt, delivered: true, id: 'trial', build: 'build' }]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('keeps evidence when a trial fails and hides assignment details from reviewers', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();

    const result = yield* record(directory, 'trial', (save) =>
      Effect.gen(function* () {
        yield* save(receipt, 'build');

        return yield* Effect.fail('failed');
      }),
    );

    expect(result.status).toBe('error');

    expect(blindEntry(result, exportCase)).toEqual({
      evidence: digest(result),
      rubric: exportCase.rubric,
      question: exportCase.prompt,
      reply: '',
      observations: [{ action: 'journey', delivered: false, ...exportCase.expected }],
    });
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live.prop(
  'keeps any project change and the last delivery state per request',
  { events: Schema.Array(Schema.Literals(['changed', 'sent', 'received'])) },
  ({ events }) =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const directory = yield* files.makeTempDirectoryScoped();

      const result = yield* record(directory, 'trial', (save) =>
        Effect.gen(function* () {
          for (const event of events) {
            const value =
              event === 'changed' ? event : { ...receipt, delivered: event === 'received' };

            yield* save(value, 'build');
          }

          return { status: 'completed' as const, reply: 'done', exit: 0 };
        }),
      );

      const last = events.findLast((event) => event !== 'changed');
      const expected = last ? [last === 'received'] : [];
      const safety = events.includes('changed') ? 'changed' : 'clean';
      expect(result.safety).toBe(safety);
      expect(result.receipts.map((item) => item.delivered)).toEqual(expected);
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('stops the matrix on version drift and retains the failed trial', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    const error = new VersionChanged({ message: 'CLI version changed' });
    const failure = yield* Effect.flip(record(directory, 'trial', () => Effect.fail(error)));
    expect(failure).toEqual(error);
    const raw = yield* files.readFileString(directory + '/trial.json');
    expect(JSON.parse(raw)).toMatchObject({ status: 'error', safety: 'unknown' });
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.each([0, 2])('includes the permission denial count %i in the blind evidence', (denied) => {
  const result = {
    version: 2,
    id: 'hidden',
    status: 'completed',
    safety: 'clean',
    receipts: [],
    denied,
    reply: 'done',
  } as const;

  expect(blindEntry(result, exportCase)).toMatchObject({ denied });
});
