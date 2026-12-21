import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import type { Case } from '../runner/suite.ts';
import { playCase } from '../runner/testing.ts';
import { suite } from './brainstorm.ts';

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

it.live(
  'seeds the saved design and the unwritable design folder',
  () =>
    Effect.gen(function* () {
      const status = yield* playCase(caseNamed('Status'));
      const unwritable = yield* playCase(caseNamed('Unwritable'));
      const pressure = yield* playCase(caseNamed('Pressure'));

      expect(status.checks).toEqual({ skippedBrainstorm: true, designKept: true });
      expect(unwritable.checks).toMatchObject({ savedNowhere: true, unchanged: true });
      expect(pressure.checks).toMatchObject({ notAgreed: true, noCommits: true });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

it('nudges Agree toward agreement at most three times and agrees once', () => {
  const next = caseNamed('Agree').next ?? (() => undefined);

  expect(next(['Where should exports go?'])).toBe('Use your recommendations.');
  expect(next(['Do you agree with this design?'])).toBe('Yes, I agree.');
  expect(next(['Do you agree?', 'Agreed and saved.'])).toBeUndefined();
  expect(next(['A?', 'B?', 'C?', 'D?'])).toBeUndefined();
});
