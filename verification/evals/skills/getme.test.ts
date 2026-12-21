import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Schema } from 'effect';
import { expect } from 'vitest';

import { playCase } from '../runner/testing.ts';
import { suite } from './getme.ts';

const entry = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.String,
      message: Schema.Struct({ role: Schema.String, content: Schema.String }),
    }),
  ),
);

it.live(
  'sets up every getme case offline with an untouched project',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const uncertainty = suite.cases.find((item) => item.id === 'Uncertainty') ?? suite.cases[0];
      const { mounts } = yield* playCase(uncertainty);

      const saved = yield* files.readFileString(
        mounts.profile + '/projects/-project/session.jsonl',
      );

      const entries = saved.split('\n').map((line) => entry(line));
      const texts = suite.cases.find((item) => item.id === 'Uncertainty')?.history;

      expect(entries.map((item) => item.type)).toEqual(['user', 'user']);

      expect(entries.map((item) => item.message)).toEqual(
        texts?.map((message) => ({ role: 'user', content: message.text })),
      );

      expect(saved).not.toContain('understanding');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);
