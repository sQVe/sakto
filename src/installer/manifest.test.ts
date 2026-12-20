import { it } from '@effect/vitest';
import { Effect, Result } from 'effect';
import { expect } from 'vitest';

import { decodeManifest } from './manifest.ts';

it.effect(
  'rejects invalid skill names, missing entries, malformed hashes and paths outside a skill',
  () =>
    Effect.gen(function* () {
      const hash = '0'.repeat(64);
      const entry = { 'SKILL.md': hash };

      for (const skills of [
        { '../other': entry },
        { plain: { 'playbooks/look.md': hash } },
        { plain: { 'SKILL.md': 'invalid' } },
        { plain: { ...entry, 'playbooks/../../../other.md': hash } },
      ]) {
        const text = JSON.stringify({ version: 1, skills });
        const result = yield* Effect.result(decodeManifest(text));
        expect(Result.isFailure(result)).toBe(true);
      }
    }),
);
