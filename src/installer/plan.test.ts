import { it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { expect } from 'vitest';

import { changes } from './plan.ts';

it.effect.prop(
  'applying a plan leaves no changes on repeat',
  { old: Schema.String, next: Schema.String },
  ({ old, next }) =>
    Effect.sync(() => {
      const installed: Record<string, string> = { 'SKILL.md': old, 'playbooks/old.md': old };
      const desired: Record<string, string> = { 'SKILL.md': next, 'playbooks/new.md': next };

      const result = new Map(Object.entries(installed));

      for (const file of changes(installed, desired)) {
        const value = desired[file];

        if (value === undefined) {
          result.delete(file);
        } else {
          result.set(file, value);
        }
      }

      const applied = Object.fromEntries(result);
      expect(applied).toEqual(desired);
      expect(changes(applied, desired)).toEqual([]);
    }),
);
