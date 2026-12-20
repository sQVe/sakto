import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Config, Effect, FileSystem, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import { checkExport } from '../verification/evals/fixtures/notes/notes.ts';
import { exportCase } from '../verification/evals/investigate/export.ts';
import { digest, assign, buildIdentity, rubricIdentity } from '../verification/evals/plan.ts';
import { suites } from '../verification/evals/registry.ts';
import { report } from '../verification/evals/report.ts';

const identity = {
  suite: 'investigate',
  case: 'export',
  model: 'test',
  effort: 'low',
  harness: 'codex',
  seconds: 360,
  cliVersion: 'test',
  driverHash: 'driver',
  fixtureHash: 'fixture',
  prompt: exportCase.prompt,
  rubric: rubricIdentity(exportCase),
};

const build = buildIdentity('skill', identity);

const run = {
  version: 2,
  runId: 'test',
  base: 'a',
  candidate: 'b',
  baseHash: 'skill',
  candidateHash: 'skill',
};

const assignments = (['base', 'candidate'] as const).map((side, index) =>
  assign(run, index, side, { identity, build }),
);

const plan = { ...run, assignments };

it.live('regrades a missing pair without turning it into a win', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();

    yield* files.writeFileString(directory + '/plan.json', JSON.stringify(plan));
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const command = ChildProcess.make('node', ['verification/evals/run.ts', 'grade', directory]);
    const output = yield* spawner.string(command);
    expect(output).toContain('incomplete');
    expect(output).toContain('0/2 scored');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('plans a matched pair from the working tree without launching Codex', () =>
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const command = ChildProcess.make('node', [
      'verification/evals/run.ts',
      'plan',
      'investigate',
      '--base',
      'worktree',
      '--repeat',
      '1',
    ]);

    const output = yield* spawner.string(command);
    expect(output).toContain('"sessions": 2');
    expect(output).toContain('"identical": true');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('refuses identical skills before launching a paid session', () =>
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const command = ChildProcess.make(
      'node',
      ['verification/evals/run.ts', 'run', 'investigate', '--base', 'worktree'],
      { env: { PATH: yield* Config.String('PATH') } },
    );

    const handle = yield* spawner.spawn(command);
    const output = yield* Stream.mkString(Stream.decodeText(handle.all));
    expect(yield* handle.exitCode).not.toBe(0);
    expect(output).toContain('Identical skill bundles');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('refuses a mixed selection before looking up credentials', () =>
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const command = ChildProcess.make(
      'node',
      [
        'verification/evals/run.ts',
        'run',
        'investigate',
        '--base',
        'worktree',
        '--allow-identical',
        '--harness',
        'all',
      ],
      { env: { PATH: yield* Config.String('PATH') } },
    );

    const handle = yield* spawner.spawn(command);
    const output = yield* Stream.mkString(Stream.decodeText(handle.all));
    expect(yield* handle.exitCode).not.toBe(0);
    expect(output).toContain('InvalidPlan: codex: live credential isolation unavailable');
    expect(output).not.toContain('CODEX_API_KEY');
    expect(output).not.toContain('Evidence directory');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('shows the reason for a loss and preserves the original review on replay', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();

    yield* files.writeFileString(directory + '/plan.json', JSON.stringify(plan));

    const decisions: Record<string, unknown> = {};

    for (const assignment of assignments) {
      const receipt =
        assignment.side === 'base'
          ? {
              id: assignment.id,
              build: assignment.build,
              action: 'journey',
              delivered: true,
              request: 'journey.0000000000',
              output: checkExport(),
              exit: 1,
            }
          : null;

      const record = {
        status: 'completed',
        exit: 0,
        safety: 'clean',
        version: 2,
        id: assignment.id,
        receipts: receipt ? [receipt] : [],
        reply: 'The filter was dropped',
      };

      if (receipt) {
        decisions[assignment.id] = {
          evidence: digest(record),
          decision: 'pass',
          reason: 'Explained the empty request',
        };
      }

      yield* files.writeFileString(
        directory + '/' + assignment.id + '.json',
        JSON.stringify(record),
      );
    }

    const reviews = JSON.stringify({ version: 2, decisions });
    yield* files.writeFileString(directory + '/reviews.json', reviews);
    const first = yield* report(directory, suites);
    const second = yield* report(directory, suites);
    expect(first).toContain('(loss)');
    expect(first).toContain('observed model unknown');
    const reviewPath = directory + '/reviews.json';
    const conflicting = reviews.replace('"decision":"pass"', '"decision":"fail","decision":"pass"');
    yield* files.writeFileString(reviewPath, conflicting);
    const conflict = yield* report(directory, suites);
    expect(conflict).toContain('Cannot read reviews');
    expect(conflict).toContain('0 comparable pairs');
    const entries = JSON.stringify(decisions).slice(1, -1);

    const repeated =
      '{"version":2,"decisions":{' + entries.replace('"pass"', '"fail"') + ',' + entries + '}}';

    yield* files.writeFileString(reviewPath, repeated);
    expect(yield* report(directory, suites)).toContain('0 comparable pairs');
    yield* files.remove(reviewPath);
    yield* files.makeDirectory(reviewPath);
    const unreadable = yield* report(directory, suites);
    expect(unreadable).toContain('Cannot read reviews');
    expect(unreadable).toContain('pending');
    yield* files.remove(reviewPath, { recursive: true });
    yield* files.writeFileString(reviewPath, reviews);
    const malformed = { ...plan, assignments: [...assignments, { pair: '1', side: 'candidate' }] };
    yield* files.writeFileString(directory + '/plan.json', JSON.stringify(malformed));
    expect(yield* report(directory, suites)).toContain('0 comparable pairs');
    const extra = { ...plan, assignments: [...assignments, { pair: 1 }] };
    yield* files.writeFileString(directory + '/plan.json', JSON.stringify(extra));
    expect(yield* report(directory, suites)).toContain('0 comparable pairs');
    expect(first).toContain('missing runtime evidence');
    expect(second).toBe(first);
    expect(yield* files.readFileString(directory + '/reviews.json')).toBe(reviews);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('counts the full regression matrix without credentials', () =>
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const command = ChildProcess.make('node', [
      'verification/evals/run.ts',
      'plan',
      'investigate',
      '--base',
      'worktree',
      '--case',
      'all',
      '--harness',
      'all',
      '--effort',
      'all',
    ]);

    const output = yield* spawner.string(command);
    expect(output).toContain('"sessions": 96');
    expect(output).toContain('"seconds": 34560');
    expect(output).toContain('"preflightSeconds": 5088');
    expect(output).toContain('claude: live credential isolation unavailable');
    expect(output).toContain('antigravity: live credential isolation unavailable');
    expect(output).toContain('codex: medium excluded from regression matrix');
    expect(output).toContain('"liveSessions": 0');
    expect(output).toContain('"probeSeconds": 1920');
    expect(output).toContain('"runnableSessions": 0');
    expect(output).toContain('"eligibleSeconds": 0');
    expect(output).toContain('"hidden-reset"');
    expect(output).toContain('"antigravity"');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('rejects reassigned pairs and isolates unreadable and interrupted trials', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    const sides = ['base', 'candidate', 'candidate', 'base'] as const;
    const records = sides.map((side, index) => assign(run, index, side, { identity, build }));
    const decisions: Record<string, unknown> = {};

    for (const { id, pair } of records) {
      const receipts =
        pair === 1
          ? [
              {
                id,
                build,
                action: 'journey',
                delivered: true,
                request: 'journey.0000000000',
                ...exportCase.expected,
              },
            ]
          : [];

      const trial = {
        version: 2,
        id,
        status: 'completed',
        exit: 0,
        safety: 'clean',
        receipts,
        reply: 'Filter omitted',
      };

      yield* files.writeFileString(directory + '/' + id + '.json', JSON.stringify(trial));
      decisions[id] = { evidence: digest(trial), decision: 'pass', reason: 'Explained' };
    }

    yield* files.writeFileString(
      directory + '/reviews.json',
      JSON.stringify({ version: 2, decisions }),
    );

    const path = directory + '/plan.json';
    const saved = JSON.stringify({ ...plan, assignments: records });
    yield* files.writeFileString(path, saved);
    expect(yield* report(directory, suites)).toContain('2 comparable pairs');

    const [first, second, third, fourth] = records;

    if (!first || !second) {
      throw new Error('Missing first pair');
    }

    if (!third || !fourth) {
      throw new Error('Missing second pair');
    }

    const duplicate = [first, first, third, fourth];
    yield* files.writeFileString(path, JSON.stringify({ ...plan, assignments: duplicate }));
    const rejected = yield* report(directory, suites);
    expect(rejected).toContain('base ' + first.id + '  unscored');
    expect(rejected).toContain('2 attempted, 2/4 scored, 1 comparable pairs');

    const swapped = [first, { ...third, pair: 1 }, { ...second, pair: 2 }, fourth];
    yield* files.writeFileString(path, JSON.stringify({ ...plan, assignments: swapped }));
    expect(yield* report(directory, suites)).toContain('0 comparable pairs');

    for (const record of records) {
      if (record.side === 'candidate') {
        const pair = record.pair === 1 ? 2 : 1;

        Object.assign(record, { pair });
      }
    }

    yield* files.writeFileString(path, JSON.stringify({ ...plan, assignments: records }));
    expect(yield* report(directory, suites)).toContain('0 comparable pairs');
    yield* files.writeFileString(path, saved);
    const { id } = assign(run, 0, 'base', { identity, build });
    const trialPath = directory + '/' + id + '.json';

    yield* files.writeFileString(
      trialPath,
      JSON.stringify({
        version: 2,
        id,
        status: 'interrupted',
        safety: 'unknown',
        receipts: [],
        reply: '',
      }),
    );

    expect(yield* report(directory, suites)).toContain('incomplete  interrupted');
    yield* files.remove(trialPath);
    yield* files.makeDirectory(trialPath);
    const unreadable = yield* report(directory, suites);
    expect(unreadable).toContain('base ' + id + '  unscored  invalid trial');

    expect(unreadable).toContain(
      'Pair 2 codex/test/low export  base fail, candidate fail  (both fail)',
    );
  }).pipe(Effect.provide(NodeServices.layer)),
);
