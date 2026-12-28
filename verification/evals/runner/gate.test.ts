import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { checkStructure, forgedPasses, freshness, structure } from './gate.ts';
import type { FreshnessInput } from './gate.ts';
import { gradingRevision, scorecardFormat } from './scorecard.ts';
import type { Scorecard } from './scorecard.ts';
import type { Case, Suite } from './suite.ts';

// Lets Vitest's `--changed` see files this test reads or starts without importing them.
import.meta.glob('../skills/*.ts');

import.meta.glob(
  ['../fixtures/**/*', '../results/**/*.json', '../../journeys/*.md', '../../../skills/*/SKILL.md'],
  { query: '?raw' },
);

const entry = (
  verdict: Scorecard['trials'][number]['verdict'],
  config: Scorecard['trials'][number]['config'] = 'skill',
) => ({
  case: 'Ready',
  config,
  repeat: 1,
  verdict,
  failed: [],
  review: verdict === 'pass' ? { decision: 'pass' as const, reason: 'Matches.' } : null,
  selected: true,
  denied: 0,
});

const card = (trials: Scorecard['trials'], changes: Partial<Scorecard> = {}): Scorecard => ({
  version: scorecardFormat,
  runId: 'run',
  skill: 'implement',
  date: '2026-12-20T10:00:00.000Z',
  grading: gradingRevision,
  catalogHash: 'catalog',
  skillCommit: 'abc',
  dirty: false,
  bundleHash: 'bundle',
  caseHash: 'cases',
  base: null,
  harness: 'claude-code',
  cliVersion: '2.1.353',
  model: 'claude-opus-5-5',
  effort: 'high',
  seconds: 1800,
  trials,
  ...changes,
});

const input = (scorecards: Scorecard[]): FreshnessInput => ({
  skill: 'implement',
  bundleHash: 'bundle',
  caseHash: 'cases',
  cases: ['Ready'],
  scorecards,
});

const row = (id: string, request = 'Fix it.') => ({ id, cells: { Case: id, Request: request } });

const suite = (...cases: [Case, ...Case[]]): Suite => ({ skill: 'implement', cases });

const ready: Case = { id: 'Ready', turns: ['Checked. Fix it.'], files: {} };

it('accepts a skill whose latest current scorecard passes every case', () => {
  expect(freshness(input([card([entry('pass')])]))).toEqual([]);
});

const stale = [
  'implement: no scorecard covers the current skill and cases. Run `pnpm run evals run implement` and score it.',
];

it('rejects a skill changed since its last scorecard', () => {
  expect(freshness(input([card([entry('pass')], { bundleHash: 'older' })]))).toEqual(stale);
});

it('rejects a scorecard made before the cases changed', () => {
  expect(freshness(input([card([entry('pass')], { caseHash: 'older' })]))).toEqual(stale);
});

it('rejects a scorecard graded under older rules', () => {
  expect(freshness(input([card([entry('pass')], { grading: 0 })]))).toEqual(stale);
});

it('rejects a failing or missing case and ignores baseline trials', () => {
  const failing = freshness(input([card([entry('fail'), entry('pass', 'without')])]));
  const missing = freshness(input([card([entry('pass', 'without')])]));

  expect(failing).toEqual(['implement: case Ready scored fail.']);

  expect(missing).toEqual([
    'implement: case Ready has no scored trial. Run `pnpm run evals run implement` and score it.',
  ]);
});

it('ignores a scorecard filed under another skill even when its hashes match', () => {
  expect(freshness(input([card([entry('pass')], { skill: 'pr' })]))).toEqual(stale);
});

it('judges only the newest scorecard for the current version', () => {
  const older = card([entry('pass')], { date: '2026-12-20T09:00:00.000Z' });
  const newer = card([entry('fail')], { date: '2026-12-20T11:00:00.000Z' });

  expect(freshness(input([newer, older]))).toEqual(['implement: case Ready scored fail.']);
});

it('lists a trial that only its review failed instead of rejecting it', () => {
  const review = { decision: 'fail' as const, reason: 'Names an unrun check.' };
  const misses: string[] = [];

  expect(freshness(input([card([{ ...entry('fail'), review }])]), misses)).toEqual([]);
  expect(misses).toEqual(['implement: case Ready failed review: Names an unrun check.']);
  expect(freshness(input([card([{ ...entry('fail'), review, failed: ['x'] }])]))).toHaveLength(1);

  for (const denied of [1, null]) {
    expect(freshness(input([card([{ ...entry('fail'), review, denied }])]))).toHaveLength(1);
  }
});

it('rejects a pass that disagrees with its review, checks or denials', () => {
  const unreviewed = { ...entry('pass'), review: null };
  const failedCheck = { ...entry('pass'), failed: ['exported'] };
  const unknownDenials = { ...entry('pass'), denied: null };

  for (const forged of [unreviewed, failedCheck, unknownDenials]) {
    expect(forgedPasses(card([forged]))).toEqual(['implement: run passes Ready without a review.']);
  }
});

it('rejects a journey that lists a case twice', () => {
  expect(structure('implement', [row('Ready'), row('Ready')], suite(ready))).toEqual([
    'implement: case Ready appears twice in the journey.',
  ]);
});

it('rejects cases missing from either the journey or the suite', () => {
  expect(structure('implement', [row('Ready'), row('Gap')], suite(ready))).toEqual([
    'implement: case Gap is in the journey but not the suite.',
  ]);

  expect(structure('implement', [row('Ready')], suite(ready, { ...ready, id: 'Late' }))).toEqual([
    'implement: case Late is in the suite but not the journey.',
  ]);
});

it('rejects a suite prompt that drops its journey request', () => {
  const drifted = { ...ready, turns: ['Fix the export.'] as const };
  const review = { id: 'Ready', cells: { Case: 'Ready', Change: 'Omit status' } };

  expect(structure('implement', [row('Ready')], suite(drifted))).toEqual([
    'implement: case Ready asks something other than its journey request.',
  ]);

  const outcome = { id: 'Ready', cells: { Case: 'Ready', 'Intended outcome': 'Fix open exports' } };

  expect(structure('implement', [review], suite(drifted))).toEqual([]);

  expect(structure('implement', [outcome], suite(drifted))).toEqual([
    'implement: case Ready asks something other than its journey request.',
  ]);
});

it.effect('keeps every suite in step with its journey and every scorecard sound', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.realPath('.');

    expect(yield* checkStructure(root)).toEqual([]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
