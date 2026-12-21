import { Schema } from 'effect';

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

const manifestSchema = Schema.Struct({
  version: Schema.Literal(1),
  // Present when the folder took every skill, so updates add skills new to the checkout.
  all: Schema.optional(Schema.Literal(true)),
  skills: Schema.Record(skillName, record),
});

export const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(manifestSchema), {
  onExcessProperty: 'error',
});
