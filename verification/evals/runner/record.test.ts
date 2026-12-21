import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Struct } from 'effect';
import { expect } from 'vitest';

import { compare, readScorecards, score } from './record.ts';
import { evidenceOf, gradingRevision, scorecardFormat, trialFormat } from './scorecard.ts';
import type { Manifest, Trial } from './scorecard.ts';
import { caseHash } from './version.ts';

const runId = '0b8f5c3e-2a4d-4c6b-9e1f-3d5a7b9c1e2f';
const journey = '# Journey\n\n| Case  | Request |\n| ----- | ------- |\n| Ready | Fix it. |\n';
const suite = 'export const suite = {};\n';
const cases = [{ id: 'Ready', turns: ['Fix it.'], files: {} }];

const manifest: Manifest = {
  version: 1,
  runId,
  skill: 'implement',
  date: '2026-12-20T10:00:00.000Z',
  grading: gradingRevision,
  skillCommit: 'abc',
  dirty: false,
  bundleHash: 'bundle',
  caseHash: caseHash(journey, suite, cases),
  catalogHash: 'catalog',
  base: { kind: 'without' },
  harness: 'claude-code',
  cliVersion: '2.1.353',
  model: 'claude-opus-5-5',
  effort: 'high',
  seconds: 1800,
  plan: [
    { case: 'Ready', config: 'skill', repeat: 1 },
    { case: 'Ready', config: 'without', repeat: 1 },
  ],
};

const trial = (id: string, config: Trial['config']): Trial => ({
  version: trialFormat,
  id,
  runId,
  case: 'Ready',
  config,
  repeat: 1,
  planned: 1,
  turns: [
    {
      prompt: 'Fix it.',
      exit: 0,
      status: 'completed',
      reply: 'Fixed.',
      catalog: ['implement'],
      selected: config === 'skill' ? ['implement'] : [],
      actions: [],
      denied: 0,
      model: 'observed',
    },
  ],
  checks: { exported: true },
  status: ' M notes.ts\n',
  log: 'abc Fixture',
  patch: '+fixed',
  host: null,
});

const trials = [trial('a', 'skill'), trial('b', 'without')];
const failing = [trial('a', 'skill'), { ...trial('b', 'without'), checks: { exported: false } }];

const evidence = Effect.fn('evidence')(function* (
  saved: readonly object[] = trials,
  frozen: Manifest = manifest,
) {
  const files = yield* FileSystem.FileSystem;
  const root = yield* files.makeTempDirectoryScoped();
  const directory = root + '/evidence';

  yield* files.makeDirectory(directory + '/trials', { recursive: true });
  yield* files.writeFileString(directory + '/manifest.json', JSON.stringify(frozen));
  yield* files.writeFileString(directory + '/journey.md', journey);
  yield* files.writeFileString(directory + '/suite.ts', suite);
  yield* files.writeFileString(directory + '/cases.json', JSON.stringify(cases));

  for (const [index, item] of saved.entries()) {
    const folder = directory + '/trials/' + String(index);

    yield* files.makeDirectory(folder);
    yield* files.writeFileString(folder + '/trial.json', JSON.stringify(item));
  }

  return { root, directory };
});

const reviews = (evidenceFor: (item: Trial) => string, reviewed: readonly Trial[] = trials) => ({
  version: 1,
  decisions: Object.fromEntries(
    reviewed.map((item) => [
      item.id,
      { evidence: evidenceFor(item), decision: 'pass', reason: 'Matches the case.' },
    ]),
  ),
});

it.live('writes a blind packet first and a scorecard once every trial has a review', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const { root, directory } = yield* evidence(failing);

    yield* score(root, directory);

    const blind = yield* files.readFileString(directory + '/blind.json');

    expect(blind).toContain('"evidence"');
    expect(blind).not.toContain('without');
    expect(yield* readScorecards(root, 'implement')).toEqual([]);

    const passed = JSON.stringify(reviews(evidenceOf, failing));

    yield* files.writeFileString(directory + '/reviews.json', passed);
    yield* score(root, directory);

    const [card] = yield* readScorecards(root, 'implement');

    const summary = card?.trials.map(({ config, verdict, selected, failed }) => [
      config,
      verdict,
      selected,
      failed,
    ]);

    expect(summary).toEqual([
      ['skill', 'pass', true, []],
      ['without', 'fail', false, ['exported']],
    ]);

    expect(card?.base).toEqual({ kind: 'without' });
    expect(card).not.toHaveProperty('plan');
    expect(blind).toContain('# Journey');

    const again = yield* score(root, directory).pipe(Effect.flip);

    expect(again.message).toContain('already exists.');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('refuses an unfinished run, a foreign trial and changed cases', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const unfinished = yield* evidence([trial('a', 'skill')]);

    const foreign = yield* evidence([
      trial('a', 'skill'),
      { ...trial('b', 'without'), runId: '1c9a6d4f-3b5e-4d7c-8f2a-4e6b8c0d2f3a' },
    ]);

    const changed = yield* evidence();

    yield* files.writeFileString(changed.directory + '/journey.md', '# Edited\n');

    const older = yield* evidence();

    yield* files.remove(older.directory + '/cases.json');

    const failures = yield* Effect.forEach([unfinished, foreign, changed, older], (run) =>
      score(run.root, run.directory).pipe(Effect.flip),
    );

    expect(failures.map((failure) => failure.message)).toEqual([
      'The run is unfinished. Missing trials: Ready [without] 1.',
      'Trials from another run: b.',
      'The saved cases do not match the manifest.',
      'The run predates cases.json, so its cases cannot be checked. Run again.',
    ]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('refuses a review that covers different evidence and writes no scorecard', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const { root, directory } = yield* evidence();
    const stale = reviews(() => 'older evidence');

    yield* files.writeFileString(directory + '/reviews.json', JSON.stringify(stale));

    const failure = yield* score(root, directory).pipe(Effect.flip);

    expect(failure.message).toBe('Review of a covers other evidence.');
    expect(yield* readScorecards(root, 'implement')).toEqual([]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('refuses to score while a trial awaits review', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const { root, directory } = yield* evidence();
    const partial = reviews(evidenceOf);

    delete partial.decisions.b;
    yield* files.writeFileString(directory + '/reviews.json', JSON.stringify(partial));

    const failure = yield* score(root, directory).pipe(Effect.flip);

    expect(failure.message).toBe('Trial b awaits review.');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('refuses a run under an older grading revision before writing anything', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const stale = { ...manifest, grading: gradingRevision - 1 };
    const { root, directory } = yield* evidence(trials, stale);
    const error = yield* score(root, directory).pipe(Effect.flip);

    expect(error.message).toContain('grading revision');
    expect(yield* files.exists(directory + '/blind.json')).toBe(false);

    yield* files.writeFileString(directory + '/reviews.json', JSON.stringify(reviews(evidenceOf)));
    yield* score(root, directory).pipe(Effect.flip);

    expect(yield* readScorecards(root, 'implement')).toEqual([]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('names the fix for a retired or newer trial format', () =>
  Effect.gen(function* () {
    const first = trial('a', 'skill');
    const second = trial('b', 'without');
    const { root, directory } = yield* evidence([{ ...first, version: 1 }, second]);
    const retired = yield* score(root, directory).pipe(Effect.flip);

    expect(retired.message).toContain('retired trial format 1');

    const newer = yield* evidence([first, { ...second, version: trialFormat + 1 }]);
    const ahead = yield* score(newer.root, newer.directory).pipe(Effect.flip);

    expect(ahead.message).toContain('newer trial format');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('compares the newest scorecard with the previous one or a stated baseline', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.makeTempDirectoryScoped();
    const folder = root + '/verification/evals/results/implement';
    const run = Struct.omit(manifest, ['plan']);

    yield* files.makeDirectory(folder, { recursive: true });

    for (const [index, model] of ['first', 'second', 'third'].entries()) {
      const id = String(index + 1).repeat(8) + '-2a4d-4c6b-9e1f-3d5a7b9c1e2f';
      const date = '2026-12-2' + String(index) + 'T10:00:00.000Z';
      const card = { ...run, version: scorecardFormat, runId: id, date };

      yield* files.writeFileString(
        folder + '/' + model + '.json',
        JSON.stringify({ ...card, model, trials: [] }),
      );
    }

    yield* files.writeFileString(folder + '/retired.json', JSON.stringify({ version: 1 }));
    yield* files.writeFileString(folder + '/newer.json', JSON.stringify({ version: 99 }));

    expect(yield* readScorecards(root, 'implement')).toHaveLength(3);
    expect(yield* compare(root, 'implement')).toContain('"second" -> "third"');
    const baseline = '11111111-2a4d-4c6b-9e1f-3d5a7b9c1e2f';

    expect(yield* compare(root, 'implement', baseline)).toContain('"first" -> "third"');

    const missing = yield* compare(root, 'implement', 'gone').pipe(Effect.flip);

    expect(missing.message).toBe('implement has no scorecard for run gone.');

    const newest = '33333333-2a4d-4c6b-9e1f-3d5a7b9c1e2f';
    const itself = yield* compare(root, 'implement', newest).pipe(Effect.flip);

    expect(itself.message).toBe('Run ' + newest + ' is the newest. Name an older one.');
  }).pipe(Effect.provide(NodeServices.layer)),
);
