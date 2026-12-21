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

const versionOne = Schema.Struct({
  version: Schema.Literal(1),
  skills: Schema.Record(skillName, record),
});

const versionTwo = Schema.Struct({
  version: Schema.Literal(2),
  // True when the folder took every skill, so updates add skills new to the checkout.
  all: Schema.Boolean,
  skills: Schema.Record(skillName, record),
});

export const manifestVersion = 2;

const decodeVersion = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ version: Schema.Finite })),
);

const decodeAny = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Union([versionOne, versionTwo])),
  {
    onExcessProperty: 'error',
  },
);

interface Manifest {
  all: boolean;
  skills: typeof versionTwo.Type.skills;
}

export const isNewerManifest = (text: string): boolean =>
  decodeVersion(text).pipe(Option.exists(({ version }) => version > manifestVersion));

export const decodeManifest = (text: string): Effect.Effect<Manifest, Schema.SchemaError> =>
  decodeAny(text).pipe(
    Effect.map((manifest) => ({
      all: manifest.version === 2 && manifest.all,
      skills: manifest.skills,
    })),
  );
