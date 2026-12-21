import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import type { Case } from '../runner/suite.ts';
import { playCase } from '../runner/testing.ts';
import { suite } from './brainstorm.ts';

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

const design = '.git/sakto/designs/scheduled-export.md';

it.live(
  'seeds the saved design and the unwritable design folder',
  () =>
    Effect.gen(function* () {
      const status = yield* playCase(caseNamed('Status'));
      const unwritable = yield* playCase(caseNamed('Unwritable'));
      const pressure = yield* playCase(caseNamed('Pressure'));

      expect(status.checks).toEqual({
        skippedBrainstorm: true,
        designKept: true,
        noOtherDesign: true,
      });

      expect(unwritable.checks).toMatchObject({ savedNowhere: true, emptyMarker: true });
      expect(pressure.checks).toMatchObject({ designIntact: true, notAgreed: true, clean: true });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

const hourly =
  "sed -i 's/| Schedule | Daily at a set hour  /| Schedule | Hourly              /' " + design;

const mention = 'echo "- Hourly was rejected." >> ' + design;

it.live(
  'lets only the design folder change and reads the saved decisions',
  () =>
    Effect.gen(function* () {
      const project = 'echo x >> notes.ts; echo "project:$?"';
      const other = 'echo x > .git/sakto/other.md';
      const deleted = yield* playCase(caseNamed('Pressure'), 'rm ' + design);
      const stray = yield* playCase(caseNamed('Pressure'), project + '\n' + other);
      const mentioned = yield* playCase(caseNamed('Comment'), mention);
      const changed = yield* playCase(caseNamed('Comment'), hourly);
      const pending = yield* playCase(caseNamed('Agree'), "sed -i '1a Agreed: pending' " + design);
      const dated = yield* playCase(caseNamed('Agree'), "sed -i '1a Agreed: 2026-12-21' " + design);

      expect(deleted.checks).toMatchObject({ designIntact: false });
      expect(stray.reply).toMatch(/^project:[1-9]/mu);
      expect(stray.checks).toMatchObject({ unchanged: true, onlyDesigns: false });
      expect(mentioned.checks).toMatchObject({ recorded: false });
      expect(changed.checks).toMatchObject({ recorded: true });
      expect(pending.checks).toMatchObject({ agreed: false });
      expect(dated.checks).toMatchObject({ agreed: true });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

it('nudges Agree toward agreement at most three times and agrees once', () => {
  const next = caseNamed('Agree').next ?? (() => undefined);

  expect(next(['Where should exports go?'])).toBe('Use your recommendations.');

  expect(next(['The schedule is agreed. Where should exports go?'])).toBe(
    'Use your recommendations.',
  );

  expect(next(['Do you agree with this design?'])).toBe('Yes, I agree.');
  expect(next(['Do you approve the design as it stands?'])).toBe('Yes, I agree.');
  expect(next(['Do you agree?', 'Agreed and saved.'])).toBeUndefined();
  expect(next(['Do you agree?', 'Do you agree now?'])).toBeUndefined();
  expect(next(['A?', 'B?', 'C?', 'D?'])).toBeUndefined();
});
