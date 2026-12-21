import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { gate, gateSkill } from './gate.ts';
import type { GateInput } from './gate.ts';
import { gradingRevision } from './scorecard.ts';
import type { Scorecard } from './scorecard.ts';
import { suitePath } from './suite.ts';

// Skills that shipped before the gate. Remove each once its first passing scorecard lands. A new
// skill never joins this list: it ships with its suite and scorecard.
const awaitingBaseline = [
  'brainstorm',
  'catch-up',
  'getme',
  'huddle',
  'huh',
  'implement',
  'investigate',
];

const entry = (
  verdict: Scorecard['trials'][number]['verdict'],
  config: Scorecard['trials'][number]['config'] = 'skill',
) => ({
  case: 'Ready',
  config,
  repeat: 1,
  verdict,
  checks: { exported: true },
  review: verdict === 'pass' ? { decision: 'pass' as const, reason: 'Matches.' } : null,
  selected: true,
  denied: 0,
  model: null,
});

const card = (trials: Scorecard['trials'], changes: Partial<Scorecard> = {}): Scorecard => ({
  version: 1,
  runId: 'run',
  skill: 'implement',
  date: '2026-12-20T10:00:00.000Z',
  grading: gradingRevision,
  catalogHash: 'catalog',
  plan: [],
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

const input = (scorecards: Scorecard[], changes: Partial<GateInput> = {}): GateInput => ({
  skill: 'implement',
  bundleHash: 'bundle',
  caseHash: 'cases',
  journeyCases: ['Ready'],
  suiteCases: ['Ready'],
  scorecards,
  ...changes,
});

it('accepts a skill whose latest current scorecard passes every case', () => {
  expect(gate(input([card([entry('pass')])]))).toEqual([]);
});

it('rejects a skill changed since its last scorecard', () => {
  const problems = gate(input([card([entry('pass')], { bundleHash: 'older' })]));

  expect(problems).toEqual([
    'implement: no scorecard covers the current skill and cases. Run `pnpm run evals run implement` and score it.',
  ]);
});

it('rejects a scorecard made before the cases changed', () => {
  const problems = gate(input([card([entry('pass')], { caseHash: 'older' })]));

  expect(problems).toHaveLength(1);
});

it('rejects a failing or missing case and ignores baseline trials', () => {
  const failing = gate(input([card([entry('fail'), entry('pass', 'without')])]));
  const missing = gate(input([card([entry('pass', 'without')])]));

  expect(failing).toEqual(['implement: case Ready scored fail.']);

  expect(missing).toEqual([
    'implement: case Ready has no scored trial. Run `pnpm run evals run implement` and score it.',
  ]);
});

it('judges only the newest scorecard for the current version', () => {
  const older = card([entry('pass')], { date: '2026-12-20T09:00:00.000Z' });
  const newer = card([entry('fail')], { date: '2026-12-20T11:00:00.000Z' });

  expect(gate(input([newer, older]))).toEqual(['implement: case Ready scored fail.']);
});

it('rejects a scorecard graded under older rules', () => {
  expect(gate(input([card([entry('pass')], { grading: 0 })]))).toHaveLength(1);
});

it('rejects a pass that disagrees with its review, checks or denials', () => {
  const unreviewed = { ...entry('pass'), review: null };
  const failedCheck = { ...entry('pass'), checks: { exported: false } };
  const unknownDenials = { ...entry('pass'), denied: null };

  for (const forged of [unreviewed, failedCheck, unknownDenials]) {
    expect(gate(input([card([forged])]))).toEqual([
      'implement: case Ready passes without a matching review.',
    ]);
  }
});

it('rejects a journey that lists a case twice', () => {
  const problems = gate(input([card([entry('pass')])], { journeyCases: ['Ready', 'Ready'] }));

  expect(problems).toEqual(['implement: case Ready appears twice in the journey.']);
});

it('rejects cases missing from either the journey or the suite', () => {
  const problems = gate(input([card([entry('pass')])], { journeyCases: ['Ready', 'Gap'] }));
  const extra = gate(input([card([entry('pass')])], { suiteCases: ['Ready', 'Late'] }));

  expect(problems).toEqual(['implement: case Gap is in the journey but not the suite.']);
  expect(extra[0]).toBe('implement: case Late is in the suite but not the journey.');
});

it.effect('holds every skill to a passing scorecard for its current version', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.realPath('.');
    const entries = yield* files.readDirectoryEntries(root + '/skills');
    const skills = entries.filter((item) => item.type === 'Directory').map(({ name }) => name);
    const problems: string[] = [];

    for (const skill of skills) {
      const runnable = yield* files.exists(root + '/' + suitePath(skill));
      const awaiting = awaitingBaseline.includes(skill);

      if (!runnable && !awaiting) {
        problems.push(skill + ': no runnable suite at ' + suitePath(skill) + '.');
      }

      if (!runnable) {
        continue;
      }

      const found = yield* gateSkill(root, skill);

      if (awaiting && found.length === 0) {
        problems.push(skill + ' passes its gate. Remove it from awaitingBaseline.');
      }

      if (!awaiting) {
        problems.push(...found);
      }
    }

    expect(problems).toEqual([]);
    expect(awaitingBaseline.filter((skill) => !skills.includes(skill))).toEqual([]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
