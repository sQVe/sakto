import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Schema } from 'effect';
import { expect } from 'vitest';

import { stage } from '../../src/guidance.ts';
import { digest, limits, order } from './plan.ts';

it.effect.prop(
  'balances both revisions and reverses the second pair',
  { first: Schema.Boolean },
  ({ first }) =>
    Effect.sync(() => {
      const sides = order(2, first);

      const expected = first
        ? ['base', 'candidate', 'candidate', 'base']
        : ['candidate', 'base', 'base', 'candidate'];

      expect(sides).toEqual(expected);
    }),
);

it('stages both links without changing example text', () => {
  const source =
    '[diagnosis](../../playbooks/diagnose.md) [verify](../../playbooks/verify.md) ../../playbooks/';

  expect(stage(source).text).toBe(
    '[diagnosis](playbooks/diagnose.md) [verify](playbooks/verify.md) ../../playbooks/',
  );
});

it('stages shared principles in other suites', () => {
  expect(stage('[guard](../../principles/guard.md)').text).toBe('[guard](principles/guard.md)');
});

it('uses stable key ordering even for canonically equivalent Unicode names', () => {
  const first = { é: 1, 'e\u0301': 2 };
  const second = { 'e\u0301': 2, é: 1 };
  expect(digest(first)).toBe(digest(second));
});

it.live('allows a full driver request within the client wait and both checks within smoke', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const script = yield* files.readFileString(import.meta.dirname + '/investigate/fixtures/check');
    const attempts = /-ge (\d+)/u.exec(script);
    const delay = /sleep ([\d.]+)/u.exec(script);
    const wait = Number(attempts?.[1]) * Number(delay?.[1]);
    expect(wait).toBeGreaterThan(limits.request);

    expect(limits.smoke).toBeGreaterThan(
      2 * limits.monitorPhase + limits.probe + 2 * limits.request,
    );
  }).pipe(Effect.provide(NodeServices.layer)),
);

it('rewrites reference definitions and preserves examples', () => {
  const example = '```md\n[demo](../../playbooks/example.md)\n```\n';
  const source = example + '[guide][ref]\n\n[ref]: ../../playbooks/look.md';
  expect(stage(source).text).toBe(example + '[guide][ref]\n\n[ref]: playbooks/look.md');
});
