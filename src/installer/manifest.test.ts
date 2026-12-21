import { readFileSync } from 'node:fs';

import { it } from '@effect/vitest';
import { Effect, Result } from 'effect';
import { expect } from 'vitest';

import { decodeManifest, isNewerManifest } from './manifest.ts';

const fixture = (name: string) =>
  readFileSync(new URL('fixtures/' + name + '.json', import.meta.url), 'utf8');

it.effect('reads the previous manifest as chosen skills and the current one as recorded', () =>
  Effect.gen(function* () {
    const previous = yield* decodeManifest(fixture('manifest-v1'));
    const current = yield* decodeManifest(fixture('manifest-v2'));
    expect(previous.all).toBe(false);
    expect(current.all).toBe(true);
    expect(Object.keys(current.skills)).toEqual(['plain']);
  }),
);

it.effect('tells a newer manifest apart from a malformed one', () =>
  Effect.gen(function* () {
    expect(isNewerManifest(fixture('manifest-v3'))).toBe(true);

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
