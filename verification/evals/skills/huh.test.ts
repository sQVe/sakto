import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Schema } from 'effect';
import { expect } from 'vitest';

import { playCase } from '../runner/testing.ts';
import { suite } from './huh.ts';

const entry = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.String,
      uuid: Schema.String,
      parentUuid: Schema.NullOr(Schema.String),
      message: Schema.Struct({
        content: Schema.Union([
          Schema.String,
          Schema.Array(Schema.Struct({ text: Schema.String })),
        ]),
      }),
    }),
  ),
);

it.live(
  'seeds both earlier replies of Meaning as a saved session',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const meaning = suite.cases.find((item) => item.id === 'Meaning') ?? suite.cases[0];

      expect(meaning.id).toBe('Meaning');

      const { mounts } = yield* playCase(meaning);

      const saved = yield* files.readFileString(
        mounts.profile + '/projects/-project/session.jsonl',
      );

      const entries = saved.split('\n').map((line) => entry(line));
      const [status, question, login] = entries;
      const seeded = meaning.history?.map((message) => message.text);

      const texts = entries.map(({ message }) =>
        typeof message.content === 'string' ? message.content : message.content[0]?.text,
      );

      expect(entries.map((item) => item.type)).toEqual(['assistant', 'user', 'assistant']);

      expect([status?.parentUuid, question?.parentUuid, login?.parentUuid]).toEqual([
        null,
        status?.uuid,
        question?.uuid,
      ]);

      expect(texts).toEqual(seeded);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);
