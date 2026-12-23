import { it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { expect } from 'vitest';

import { changes, checksum, planRemoval, planSkill } from './plan.ts';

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

it('refuses a foreign directory without planning any writes', () => {
  const plan = planSkill('Directory', undefined, { 'SKILL.md': 'new' }, new Map());
  expect(plan).toEqual({ action: 'foreign' });
});

it('refuses a local edit even when another file needs updating', () => {
  const previous = { 'SKILL.md': 'old', 'playbooks/look.md': 'original' };

  const observed = new Map([
    ['SKILL.md', 'old'],
    ['playbooks/look.md', 'edited'],
  ]);

  const plan = planSkill('Directory', previous, { 'SKILL.md': 'new' }, observed);
  expect(plan).toEqual({ action: 'conflict', paths: ['playbooks/look.md'] });
});

it.effect.prop(
  'a newly installed skill needs no writes when selected again',
  { text: Schema.String },
  ({ text }) =>
    Effect.sync(() => {
      const bundle = { 'SKILL.md': text };
      const added = planSkill(undefined, undefined, bundle, new Map());
      expect(added.action).toBe('add');

      if (added.action === 'add') {
        const observed = new Map(Object.entries(added.desired));
        const repeat = planSkill('Directory', added.desired, bundle, observed);
        expect(repeat).toEqual({ action: 'unchanged', desired: added.desired });
      }
    }),
);

it('removes only unchanged files of a dropped skill and skips missing ones', () => {
  const previous = { 'SKILL.md': 'a', 'playbooks/look.md': 'b' };
  const missing = new Map([['SKILL.md', 'a']]);

  const edited = new Map([
    ['SKILL.md', 'a'],
    ['playbooks/look.md', 'changed'],
  ]);

  expect(planRemoval('Directory', previous, missing)).toEqual({
    conflicts: [],
    removals: [{ file: 'SKILL.md', previous: 'a' }],
  });

  expect(planRemoval('Directory', previous, edited).conflicts).toEqual(['playbooks/look.md']);
  expect(planRemoval('SymbolicLink', previous, missing).conflicts).toEqual(['']);
  expect(planRemoval(undefined, previous, missing)).toEqual({ conflicts: [], removals: [] });
});

it('accepts files an interrupted install already wrote', () => {
  const bundle = { 'a.md': 'new', 'b.md': 'new' };
  const previous = { 'a.md': checksum('old'), 'b.md': checksum('old') };

  const observed = new Map([
    ['a.md', checksum('new')],
    ['b.md', checksum('old')],
  ]);

  expect(planSkill('Directory', previous, bundle, observed)).toMatchObject({
    action: 'update',
    writes: [{ file: 'b.md', previous: checksum('old'), text: 'new' }],
  });
});

it('only records a skill whose files already match the bundle', () => {
  const bundle = { 'SKILL.md': 'new' };
  const desired = { 'SKILL.md': checksum('new') };
  const observed = new Map(Object.entries(desired));
  const older = { 'SKILL.md': checksum('old') };

  expect(planSkill('Directory', undefined, bundle, observed)).toEqual({
    action: 'record',
    desired,
  });

  expect(planSkill('Directory', older, bundle, observed)).toEqual({ action: 'record', desired });
});
