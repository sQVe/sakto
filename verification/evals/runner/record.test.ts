import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { readScorecards, score } from './record.ts';
import { evidenceOf, gradingRevision } from './scorecard.ts';
import type { Manifest, Trial } from './scorecard.ts';
import { caseHash } from './version.ts';

const runId = '0b8f5c3e-2a4d-4c6b-9e1f-3d5a7b9c1e2f';
const journey = '# Journey\n';
const suite = 'export const suite = {};\n';
const inputs = '{"cases":[],"labs":{}}';

const manifest: Manifest = {
  version: 1,
  runId,
  skill: 'implement',
  date: '2026-12-20T10:00:00.000Z',
  grading: gradingRevision,
  skillCommit: 'abc',
  dirty: false,
  bundleHash: 'bundle',
  caseHash: caseHash(journey, suite, inputs),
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
  version: 1,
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
  gitFiles: {},
  lab: { 'github.log': '{"args":["pr","list"],"kind":"read"}\n' },
  verification: null,
  patch: '+fixed',
});

const trials = [trial('a', 'skill'), trial('b', 'without')];

const evidence = Effect.fn('evidence')(function* (saved: readonly Trial[] = trials) {
  const files = yield* FileSystem.FileSystem;
  const root = yield* files.makeTempDirectoryScoped();
  const directory = root + '/evidence';

  yield* files.makeDirectory(directory + '/trials', { recursive: true });
  yield* files.writeFileString(directory + '/manifest.json', JSON.stringify(manifest));
  yield* files.writeFileString(directory + '/journey.md', journey);
  yield* files.writeFileString(directory + '/suite.ts', suite);
  yield* files.writeFileString(directory + '/inputs.json', inputs);

  for (const item of saved) {
    yield* files.makeDirectory(directory + '/trials/' + item.id);

    yield* files.writeFileString(
      directory + '/trials/' + item.id + '/trial.json',
      JSON.stringify(item),
    );
  }

  return { root, directory };
});

const reviews = (evidenceFor: (item: Trial) => string) => ({
  version: 1,
  decisions: Object.fromEntries(
    trials.map((item) => [
      item.id,
      { evidence: evidenceFor(item), decision: 'pass', reason: 'Matches the case.' },
    ]),
  ),
});

it.live('writes a blind packet first and a scorecard once every trial has a review', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const { root, directory } = yield* evidence();

    yield* score(root, directory);

    const blind = yield* files.readFileString(directory + '/blind.json');

    expect(blind).toContain('"evidence"');
    expect(blind).not.toContain('without');
    expect(yield* readScorecards(root, 'implement')).toEqual([]);

    yield* files.writeFileString(directory + '/reviews.json', JSON.stringify(reviews(evidenceOf)));
    yield* score(root, directory);

    const [card] = yield* readScorecards(root, 'implement');

    expect(card?.trials.map((item) => [item.config, item.verdict, item.selected])).toEqual([
      ['skill', 'pass', true],
      ['without', 'pass', false],
    ]);

    expect(card?.base).toEqual({ kind: 'without' });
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

    const failures = yield* Effect.forEach([unfinished, foreign, changed], (run) =>
      score(run.root, run.directory).pipe(Effect.flip),
    );

    expect(failures.map((failure) => failure.message)).toEqual([
      'The run is unfinished. Missing trials: Ready [without] 1.',
      'Trials from another run: b.',
      'The saved cases do not match the manifest.',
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
