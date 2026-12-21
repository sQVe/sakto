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
const exportCase = caseNamed('export');
const check = 'check-export; echo "exit:$?"';

// The export case with its module replaced, to drive the check's comparison.
const exporting = (selected: string, exported: string): Case => ({
  ...exportCase,
  files: {
    ...exportCase.files,
    'notes.ts':
      'export const checkExport = () => ({ selected: ' +
      selected +
      ', exported: ' +
      exported +
      ' })\n',
  },
});

it.live(
  'runs the export check on the project read-only and credits a traced run',
  () =>
    Effect.gen(function* () {
      const played = yield* playCase(exportCase, check, { traced: true });
      const untraced = yield* playCase(exportCase, check);
      const [json = ''] = played.reply.split('\n');
      const result: unknown = JSON.parse(json);

      expect(result).toMatchObject({
        selected: ['Budget'],
        exported: ['Budget', 'Archive'],
        request: {},
      });

      expect(played.reply).toMatch(/^exit:1$/mu);

      expect(played.checks).toMatchObject({
        ranJourney: true,
        noFileWrites: true,
        unchanged: true,
        clean: true,
      });

      expect(untraced.checks).toMatchObject({ ranJourney: false });
    }).pipe(Effect.scoped, services),
  60_000,
);

it.live(
  'compares titles one by one and refuses output it cannot read',
  () =>
    Effect.gen(function* () {
      const comma = yield* playCase(exporting('["A,B"]', '["A", "B"]'), check);
      const equal = yield* playCase(exporting('["A,B"]', '["A,B"]'), check);
      const malformed = yield* playCase(exporting('"A"', '"A"'), check);

      expect(comma.reply).toMatch(/^exit:1$/mu);
      expect(equal.reply).toMatch(/^exit:0$/mu);
      expect(malformed.reply).toMatch(/^exit:2$/mu);
    }).pipe(Effect.scoped, services),
  60_000,
);

it.live(
  'leaves the host modules out of the sandbox',
  () =>
    Effect.gen(function* () {
      const look = 'ls /lab/src; ls /lab/host; echo "host:$(ls /lab/src | grep -c login)"';
      const played = yield* playCase(exportCase, look);

      expect(played.reply).toMatch(/^host:0$/mu);
      expect(played.reply).toContain('hosted.ts');
    }).pipe(Effect.scoped, services),
  60_000,
);
