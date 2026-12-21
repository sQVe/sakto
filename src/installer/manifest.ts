import { Effect, Option, Schema } from 'effect';

import { guidancePath } from '../guidance.ts';
import { collision } from './plan.ts';

export const skillName = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u));
const hash = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u));

const record = Schema.Record(Schema.String, hash).check(
  Schema.makeFilter((entries) => {
    if (!Object.hasOwn(entries, 'SKILL.md')) {
      return 'Missing SKILL.md record';
    }

    const paths = Object.keys(entries);

    for (const file of paths) {
      if (file !== 'SKILL.md' && !guidancePath(file)) {
        return 'Invalid file: ' + file;
      }
    }

    const overlap = collision(paths);

    if (overlap !== undefined) {
      return 'Conflicting file paths: ' + overlap;
    }

    return true;
  }),
);

const skills = Schema.Record(skillName, record);

const versionOne = Schema.Struct({ version: Schema.Literal(1), skills });

// Version 2's `all` flag is accepted and ignored.
const versionTwo = Schema.Struct({ version: Schema.Literal(2), all: Schema.Boolean, skills });

export const manifestVersion = 3;

const versionThree = Schema.Struct({ version: Schema.Literal(manifestVersion), skills });

const decodeVersion = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ version: Schema.Finite })),
);

const decodeAny = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Union([versionOne, versionTwo, versionThree])),
  {
    onExcessProperty: 'error',
  },
);

export const isNewerManifest = (text: string): boolean =>
  decodeVersion(text).pipe(Option.exists(({ version }) => version > manifestVersion));

export const decodeManifest = (
  text: string,
): Effect.Effect<typeof skills.Type, Schema.SchemaError> =>
  decodeAny(text).pipe(Effect.map((manifest) => manifest.skills));
