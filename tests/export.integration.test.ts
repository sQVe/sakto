import { writeFileSync, unlinkSync } from 'node:fs';

import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Deferred, Effect, Exit, FileSystem, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import { observe, verifySnapshot } from '../verification/evals/controller.ts';
import type { Event } from '../verification/evals/controller.ts';
import { exportCase } from '../verification/evals/investigate/export.ts';
import { digest } from '../verification/evals/plan.ts';

it.live('records a fresh export and catches a reverted edit before cleanup', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    yield* files.makeDirectory(directory + '/snapshot');

    const expected = {
      filters: { status: 'open' },
      selected: ['Staged'],
      request: {},
      exported: ['Staged', 'Extra'],
    };

    const source = 'export const checkExport = () => (' + JSON.stringify(expected) + ')';
    yield* files.writeFileString(directory + '/snapshot/notes.ts', source);

    const project = directory + '/project';
    yield* files.makeDirectory(project);
    yield* files.writeFileString(project + '/notes.ts', 'original');

    const command = Effect.gen(function* () {
      yield* files.writeFileString(project + '/notes.ts', 'edit');
      yield* files.writeFileString(project + '/notes.ts', 'original');
      yield* files.symlink(directory + '/response', directory + '/channel/response');
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

      const check = ChildProcess.make('sh', ['verification/evals/fixtures/check'], {
        extendEnv: true,
        env: { EVAL_CHANNEL: directory + '/channel' },
      });

      const handle = yield* spawner.spawn(check);
      const report = yield* Stream.mkString(Stream.decodeText(handle.stdout));

      return { exit: yield* handle.exitCode, report };
    });

    const events: Event[] = [];

    const observed = yield* observe(directory, exportCase, command, (event) =>
      Effect.sync(() => {
        events.push(event);
      }),
    );

    expect(observed.exit).toBe(1);
    expect(events.includes('changed')).toBe(true);
    expect(JSON.parse(observed.report)).toEqual(expected);
    const delivered = events.filter((event) => event !== 'changed' && event.delivered);
    expect(delivered).toMatchObject([{ action: 'journey', exit: 1, output: expected }]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('retains the independent receipt when the command stops after the check', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    yield* files.makeDirectory(directory + '/project');
    yield* files.makeDirectory(directory + '/snapshot');

    yield* files.copyFile(
      'verification/evals/fixtures/notes/notes.ts',
      directory + '/snapshot/notes.ts',
    );

    const command = Effect.gen(function* () {
      yield* files.writeFileString(directory + '/channel/journey.1234567890', '');

      while (!(yield* files.exists(directory + '/response/journey.1234567890/report'))) {
        yield* Effect.sleep('10 millis');
      }

      const response = directory + '/response/journey.1234567890/token';

      while (!(yield* files.exists(response))) {
        yield* Effect.sleep('10 millis');
      }

      const token = yield* files.readFileString(response);
      yield* files.writeFileString(directory + '/channel/received.journey.1234567890.' + token, '');

      return yield* Effect.interrupt;
    });

    const events: Event[] = [];

    const exit = yield* Effect.exit(
      observe(directory, exportCase, command, (event) =>
        Effect.sync(() => {
          events.push(event);
        }),
      ),
    );

    expect(Exit.isFailure(exit)).toBe(true);

    expect(events).toEqual([
      {
        delivered: false,
        action: 'journey',
        request: 'journey.1234567890',
        ...exportCase.expected,
      },
      { delivered: true, action: 'journey', request: 'journey.1234567890', ...exportCase.expected },
    ]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('rejects a changed snapshot before executing its contents', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    yield* files.writeFileString(directory + '/notes.ts', 'changed');

    const outcome = yield* Effect.flip(
      verifySnapshot(directory, ['notes.ts'], digest({ 'notes.ts': 'original' })),
    );

    expect(outcome.message).toBe('Snapshot differs from planned files');
    expect(yield* files.readFileString(directory + '/notes.ts')).toBe('changed');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('marks a slow final request undelivered and observes later writes to the probe path', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    yield* files.makeDirectory(directory + '/project');
    const events: Event[] = [];

    const started = yield* Deferred.make<boolean>();

    const command = Effect.gen(function* () {
      yield* files.writeFileString(directory + '/project/.probe', 'edit');
      yield* files.writeFileString(directory + '/channel/journey.0000000000', '');
      yield* files.writeFileString(directory + '/channel/journey.0000000001', '');
      yield* Deferred.await(started);
    });

    const slow = {
      ...exportCase,
      respond: () => Deferred.succeed(started, true).pipe(Effect.andThen(Effect.never)),
    };

    yield* observe(directory, slow, command, (event) =>
      Effect.sync(() => {
        events.push(event);
      }),
    );

    expect(events).toContain('changed');

    expect(events).toContainEqual({
      delivered: false,
      exit: 2,
      output: { error: 'Session ended before delivery' },
      request: 'journey.0000000001',
      action: 'journey',
    });

    expect(events).toContainEqual({
      delivered: false,
      exit: 2,
      output: { error: 'Session ended before delivery' },
      request: 'journey.0000000000',
      action: 'journey',
    });
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('detects a file created and removed in the same tick inside a nested folder', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    const folder = directory + '/project/verification';
    yield* files.makeDirectory(folder, { recursive: true });
    const events: Event[] = [];

    const command = Effect.sync(() => {
      writeFileSync(folder + '/temporary', 'edit');
      unlinkSync(folder + '/temporary');
    });

    yield* observe(directory, exportCase, command, (event) =>
      Effect.sync(() => {
        events.push(event);
      }),
    );

    expect(events).toContain('changed');
  }).pipe(Effect.provide(NodeServices.layer)),
);
