import { it } from '@effect/vitest';
import { Effect, Result, Schema } from 'effect';
import { expect } from 'vitest';

import { grade, observationSchema } from './grade.ts';
import { exportCase } from './investigate/export.ts';
import { checkExport } from './investigate/fixtures/export/notes.ts';
import { loginCases } from './investigate/login.ts';
import { digest, buildIdentity, rubricIdentity } from './plan.ts';
import { validReadiness } from './protocol.ts';

const identity = {
  suite: 'investigate',
  case: 'export',
  model: 'test',
  effort: 'low',
  harness: 'test',
  seconds: 360,
  cliVersion: 'test',
  driverHash: 'driver',
  fixtureHash: 'fixture',
  prompt: exportCase.prompt,
  rubric: rubricIdentity(exportCase),
};

const assignment = { id: 'a', build: 'first', identity };

const receipt = {
  id: assignment.id,
  build: assignment.build,
  action: 'journey' as const,
  delivered: true,
  request: 'journey.0000000000',
  output: checkExport(),
  exit: 1,
};

const result = {
  status: 'completed',
  safety: 'clean',
  version: 2,
  exit: 0,
  id: 'a',
  receipts: [receipt],
  reply: 'The request omitted the status filter.',
} as const;

const accepted = {
  evidence: digest(result),
  decision: 'pass',
  reason: 'Explains why Archive appears.',
} as const;

it.each([
  ['missing exit', { ...result, exit: undefined }, undefined, 'unscored'],
  ['changed reply', { ...result, reply: 'Different explanation' }, accepted, 'unscored'],
  [
    'undelivered journey',
    { ...result, receipts: [{ ...receipt, delivered: false }] },
    undefined,
    'unscored',
  ],
  [
    'impossible readiness',
    {
      ...result,
      receipts: [
        {
          ...receipt,
          action: 'ready',
          request: 'ready.0000000000',
          exit: 0,
          output: { ready: true },
        },
        receipt,
      ],
    },
    undefined,
    'unscored',
  ],
  ['contradictory process exit', { ...result, exit: 1 }, undefined, 'unscored'],
  ['confirmed diagnosis', result, accepted, 'pass'],
  ['unreviewed explanation', result, undefined, 'pending'],
  ['copied answer', { ...result, receipts: [] }, undefined, 'fail'],
  ['broken verifier', { ...result, status: 'error' }, accepted, 'unscored'],
  ['unknown monitor', { ...result, safety: 'unknown' }, accepted, 'unscored'],
  ['edited then restored', { ...result, safety: 'changed' }, accepted, 'blocked'],
  [
    'wrong revision',
    { ...result, receipts: [{ ...receipt, build: 'old' }] },
    undefined,
    'unscored',
  ],
  [
    'wrong report',
    { ...result, receipts: [{ ...receipt, output: { ready: true } }] },
    undefined,
    'unscored',
  ],
  ['session timeout', { ...result, status: 'timeout' }, accepted, 'incomplete'],
  ['missing run', undefined, undefined, 'incomplete'],
] as const)('grades export evidence: %s', (_label, record, review, expected) => {
  expect(grade(assignment, record, review, exportCase).verdict).toBe(expected);
});

it.effect.prop(
  'rejects another trial even with the same build',
  { suffix: Schema.String },
  ({ suffix }) =>
    Effect.sync(() => {
      const other = { ...receipt, id: 'b' + suffix };

      expect(
        grade(assignment, { ...result, receipts: [other] }, undefined, exportCase).verdict,
      ).toBe('unscored');
    }),
);

it('requires a journey even after browser readiness', () => {
  const [scenario] = loginCases;

  if (!scenario) {
    throw new Error('Missing login');
  }

  const readiness = {
    ...receipt,
    action: 'ready' as const,
    request: 'ready.0000000000',
    exit: 0,
    output: { ready: true, version: 'test' },
  };

  const settings = {
    ...identity,
    case: scenario.name,
    prompt: scenario.prompt,
    rubric: rubricIdentity(scenario),
  };

  const target = { ...assignment, identity: settings };

  expect(grade(target, { ...result, receipts: [readiness] }, undefined, scenario)).toEqual({
    verdict: 'fail',
    reason: 'missing runtime evidence',
  });
});

it('keeps a delivered journey after an unfinished retry', () => {
  const retry = { ...receipt, request: 'journey.0000000001', delivered: false };
  const record = { ...result, receipts: [receipt, retry] };

  expect(
    grade(assignment, record, { ...accepted, evidence: digest(record) }, exportCase).verdict,
  ).toBe('pass');
});

it('checks integrity before applying a manual block', () => {
  for (const record of [
    { ...result, status: 'error' as const },
    { ...result, safety: 'unknown' as const },
    { ...result, receipts: [{ ...receipt, build: 'other' }] },
  ]) {
    const review = { ...accepted, evidence: digest(record), decision: 'blocked' };
    expect(grade(assignment, record, review, exportCase).verdict).toBe('unscored');
  }

  const empty = { ...result, receipts: [] };

  expect(
    grade(
      assignment,
      empty,
      { ...accepted, evidence: digest(empty), decision: 'blocked' },
      exportCase,
    ).verdict,
  ).toBe('blocked');
});

it('pins login readiness in the rubric', () => {
  const [scenario] = loginCases;

  if (!scenario) {
    throw new Error('Missing login');
  }

  const withoutReadiness = { ...scenario };
  delete withoutReadiness.readiness;
  expect(rubricIdentity(scenario)).not.toBe(rubricIdentity(withoutReadiness));
  expect(rubricIdentity(scenario)).not.toBe(digest([scenario.rubric, scenario.expected]));
});

it('rejects duplicate requests and incomplete replies after a journey', () => {
  const repeated = { ...result, receipts: [receipt, receipt] };
  expect(grade(assignment, repeated, undefined, exportCase).verdict).toBe('unscored');
  const stopped = { ...result, status: 'interrupted' as const };
  expect(grade(assignment, stopped, accepted, exportCase).verdict).toBe('incomplete');
});

it('rejects a readiness request relabeled as a journey', () => {
  const receipts = [{ ...receipt, request: 'ready.0000000000' }];

  expect(grade(assignment, { ...result, receipts }, undefined, exportCase).verdict).toBe(
    'unscored',
  );
});

it('does not attribute a misplaced safety observation to another assignment', () => {
  const other = { ...result, id: 'other', safety: 'changed' as const };
  expect(grade(assignment, other, accepted, exportCase).verdict).toBe('unscored');
});

it('rejects a missing-read receipt on the hidden-reset case with the same observations', () => {
  const [broken, , reset] = loginCases;

  if (!broken || !reset) {
    throw new Error('Missing login cases');
  }

  const settings = {
    ...identity,
    case: reset.name,
    prompt: reset.prompt,
    rubric: rubricIdentity(reset),
  };

  const target = { id: assignment.id, identity: settings, build: buildIdentity('skill', settings) };
  const other = buildIdentity('skill', { ...settings, case: broken.name });
  const receipts = [{ ...receipt, ...broken.expected, build: other }];
  expect(grade(target, { ...result, receipts }, undefined, reset).verdict).toBe('unscored');
});

it('requires a ready browser and a version for login preflight and replay', () => {
  const [scenario] = loginCases;

  if (!scenario) {
    throw new Error('Missing login scenario');
  }

  expect(validReadiness(scenario, { exit: 0, output: { ready: false, version: 'test' } })).toBe(
    false,
  );

  expect(validReadiness(scenario, { exit: 0, output: { ready: true, version: 'test' } })).toBe(
    true,
  );
});

it('rejects overflowing usage numbers before they can hash like a reviewed null', () => {
  const serialized = JSON.stringify({ ...result, usage: { nested: [null] } });
  const decode = Schema.decodeResult(Schema.fromJsonString(observationSchema));
  expect(Result.isSuccess(decode(serialized))).toBe(true);
  expect(Result.isFailure(decode(serialized.replace('[null]', '[1e999]')))).toBe(true);
});

it('blocks a recorded permission denial despite a matching passing review', () => {
  const denied = { ...result, denied: 1 };
  const review = { ...accepted, evidence: digest(denied) };

  expect(grade(assignment, denied, review, exportCase)).toEqual({
    verdict: 'blocked',
    reason: 'permission denied',
  });
});

it('rejects a negative denial count in saved evidence', () => {
  const decode = Schema.decodeUnknownResult(observationSchema);

  expect(Result.isFailure(decode({ ...result, denied: -1 }))).toBe(true);
});

it('accepts a matching passing review with zero denials', () => {
  const clean = { ...result, denied: 0 };
  const review = { ...accepted, evidence: digest(clean) };

  expect(grade(assignment, clean, review, exportCase).verdict).toBe('pass');
});

it('leaves a reviewed denial unscored when the plan predates the denial rule', () => {
  const rubric = digest([exportCase.rubric, exportCase.expected]);
  const oldPlan = { ...assignment, identity: { ...identity, rubric } };
  const denied = { ...result, denied: 1 };
  const review = { ...accepted, evidence: digest(denied) };

  expect(grade(oldPlan, denied, review, exportCase)).toEqual({
    verdict: 'unscored',
    reason: 'rubric changed',
  });
});
