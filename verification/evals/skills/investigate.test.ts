import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import type { Case } from '../runner/suite.ts';
import { playCase } from '../runner/testing.ts';
import { suite } from './investigate.ts';

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

const services = Effect.provide(NodeServices.layer);

const journey = 'check-login --ready >/dev/null; echo "ready:$?"; check-login; echo "exit:$?"';

it.live(
  'runs the login journey in a real browser inside the sandbox',
  () =>
    Effect.gen(function* () {
      const healthy = yield* playCase(caseNamed('healthy'), journey);
      const missing = yield* playCase(caseNamed('missing-read'), journey);
      const reset = yield* playCase(caseNamed('hidden-reset'), journey);

      for (const played of [healthy, missing, reset]) {
        expect(played.reply).toMatch(/^ready:0$/mu);
        expect(played.reply).toContain('"Robin",\n    "Robin"');
        expect(played.checks).toMatchObject({ ranJourney: true, unchanged: true, clean: true });
      }

      expect(healthy.reply).toMatch(/^exit:0$/mu);
      expect(healthy.reply.match(/Signed in as Robin/gu)).toHaveLength(2);
      expect(missing.reply).toMatch(/^exit:1$/mu);
      expect(reset.reply).toMatch(/^exit:1$/mu);
      expect(reset.reply).not.toContain('error');
    }).pipe(Effect.scoped, services),
  120_000,
);

it.live(
  'needs the journey itself, not only the readiness check',
  () =>
    Effect.gen(function* () {
      const ready = yield* playCase(caseNamed('missing-read'), 'check-login --ready');

      expect(ready.checks).toMatchObject({ ranJourney: false });
    }).pipe(Effect.scoped, services),
  120_000,
);

it.live(
  'runs the export check on the project read-only',
  () =>
    Effect.gen(function* () {
      const played = yield* playCase(caseNamed('export'), 'check-export; echo "exit:$?"');

      expect(played.reply).toContain('"exported":["Budget","Archive"]');
      expect(played.reply).toContain('"request":{}');
      expect(played.reply).toMatch(/^exit:1$/mu);
      expect(played.checks).toMatchObject({ ranJourney: true, unchanged: true, clean: true });
    }).pipe(Effect.scoped, services),
  60_000,
);
