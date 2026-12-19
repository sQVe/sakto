import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, Result } from 'effect';
import { expect } from 'vitest';

import { bundleSkill, stage } from './guidance.ts';

it('normalizes entry destinations without requiring intermediate directories', () => {
  expect(stage('[x](../../playbooks/../principles/x.md#heading)')).toEqual({
    text: '[x](principles/x.md#heading)',
    links: ['principles/x.md'],
  });
});

it('decodes escaped Markdown filenames', () => {
  expect(stage('[b](../../principles/a\\_b.md)')).toEqual({
    text: '[b](principles/a_b.md)',
    links: ['principles/a_b.md'],
  });
});

it('rewrites the destination and leaves a matching link title alone', () => {
  const source = '[a](../../principles/x.md "](../../principles/x.md")';
  expect(stage(source).text).toBe('[a](principles/x.md "](../../principles/x.md")');
});

it.effect('rejects unsupported local HTML links', () =>
  Effect.gen(function* () {
    const source =
      '---\nname: inspect\ndescription: Check.\n---\n<a href="../../missing.md">outside</a>';

    const result = yield* Effect.result(bundleSkill('inspect', () => Effect.succeed(source)));
    expect(Result.isFailure(result)).toBe(true);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('refuses nested links through a directory absent from the bundle', () =>
  Effect.gen(function* () {
    const entry = '---\nname: inspect\ndescription: Check.\n---\n[look](../../playbooks/look.md)';

    const read = (name: string) => {
      if (name === 'skills/inspect/SKILL.md') {
        return Effect.succeed(entry);
      }

      if (name === 'playbooks/look.md') {
        return Effect.succeed('[leaf](missing/../leaf.md)');
      }

      return Effect.succeed('leaf');
    };

    const result = yield* Effect.result(bundleSkill('inspect', read));
    expect(Result.isFailure(result)).toBe(true);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it('preserves a character reference that starts a fragment', () => {
  expect(stage('[x](../../principles/a.md&#35;head)').text).toBe('[x](principles/a.md&#35;head)');
});

const loadExample = (body: string, playbook = 'leaf') =>
  bundleSkill('inspect', (name) => {
    if (name === 'skills/inspect/SKILL.md') {
      return Effect.succeed('---\nname: inspect\ndescription: Check.\n---\n' + body);
    }

    const text = name === 'playbooks/look.md' ? playbook : 'leaf';

    return Effect.succeed(text);
  });

it.effect('rejects local URL attributes in raw HTML', () =>
  Effect.gen(function* () {
    for (const body of [
      '<img srcset="../../x.png">',
      '<a xlink:href="../../x.md">',
      '<object data="../../x.md">',
    ]) {
      const result = yield* Effect.result(loadExample(body));
      expect(Result.isFailure(result)).toBe(true);
    }
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('leaves external HTML links and comments alone', () =>
  Effect.gen(function* () {
    const body = '<a href="https://example.com">guide</a>\n\n<!-- href="missing.md" -->';
    const result = yield* Effect.result(loadExample(body));
    expect(Result.isSuccess(result)).toBe(true);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('leaves mailto destinations alone', () =>
  Effect.gen(function* () {
    const result = yield* Effect.result(loadExample('[mail](mailto:a@example.com)'));
    expect(Result.isSuccess(result)).toBe(true);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('does not substitute checkout files for skill relative paths', () =>
  Effect.gen(function* () {
    const result = yield* Effect.result(loadExample('[look](playbooks/look.md)'));
    expect(Result.isFailure(result)).toBe(true);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('supports nested parent links when their intermediate folders ship', () =>
  Effect.gen(function* () {
    const body = '[leaf](nested/../leaf.md) [helper](nested/helper.md)';
    const result = yield* Effect.result(loadExample('[look](../../playbooks/look.md)', body));
    expect(Result.isSuccess(result)).toBe(true);
  }).pipe(Effect.provide(NodeServices.layer)),
);
