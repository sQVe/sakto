import { readFileSync } from 'node:fs';

import { it } from '@effect/vitest';
import { Effect, Result } from 'effect';
import { expect } from 'vitest';

import { decodeManifest, isNewerManifest } from './manifest.ts';

// Lets Vitest's `--changed` see files this test reads or starts without importing them.
import.meta.glob('./fixtures/*.json', { query: '?raw' });

const fixture = (name: string) =>
  readFileSync(new URL('fixtures/' + name + '.json', import.meta.url), 'utf8');

it.effect('reads the skills of every earlier manifest version', () =>
  Effect.gen(function* () {
    for (const name of ['manifest-v1', 'manifest-v2', 'manifest-v3']) {
      expect(Object.keys(yield* decodeManifest(fixture(name)))).toEqual(['plain']);
    }
  }),
);

it.effect('tells a newer manifest apart from a malformed one', () =>
  Effect.gen(function* () {
    expect(isNewerManifest(fixture('manifest-v4'))).toBe(true);

    const malformed = fixture('manifest-v2-malformed');
    expect(isNewerManifest(malformed)).toBe(false);
    expect(Result.isFailure(yield* Effect.result(decodeManifest(malformed)))).toBe(true);
  }),
);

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
