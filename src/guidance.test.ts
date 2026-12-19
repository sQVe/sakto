import { it } from '@effect/vitest';
import { Effect, Result } from 'effect';
import { expect } from 'vitest';

import { bundleSkill, resolveDocument } from './guidance.ts';

const installedEntry = (source: string) => {
  const result = Result.getOrThrow(resolveDocument(source, 'SKILL.md'));
  const links = result.links.map((link) => link.resolved);

  return { text: result.text, links };
};

it('normalizes entry destinations without requiring intermediate directories', () => {
  expect(installedEntry('[x](../../playbooks/../principles/x.md#heading)')).toEqual({
    text: '[x](principles/x.md#heading)',
    links: ['principles/x.md'],
  });
});

it('decodes escaped Markdown filenames', () => {
  expect(installedEntry('[b](../../principles/a\\_b.md)')).toEqual({
    text: '[b](principles/a_b.md)',
    links: ['principles/a_b.md'],
  });
});

it('rewrites the destination and leaves a matching link title alone', () => {
  const source = '[a](../../principles/x.md "](../../principles/x.md")';
  expect(installedEntry(source).text).toBe('[a](principles/x.md "](../../principles/x.md")');
});

it.effect('rejects unsupported local HTML links', () =>
  Effect.gen(function* () {
    const source =
      '---\nname: inspect\ndescription: Check.\n---\n<a href="../../missing.md">outside</a>';

    const result = yield* Effect.result(bundleSkill('inspect', () => Effect.succeed(source)));
    expect(Result.isFailure(result)).toBe(true);
  }),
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
  }),
);

it('preserves a character reference that starts a fragment', () => {
  expect(installedEntry('[x](../../principles/a.md&#35;head)').text).toBe(
    '[x](principles/a.md&#35;head)',
  );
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
  }),
);

it.effect('leaves external HTML links and comments alone', () =>
  Effect.gen(function* () {
    const body = '<a href="https://example.com">guide</a>\n\n<!-- href="missing.md" -->';
    const result = yield* Effect.result(loadExample(body));
    expect(Result.isSuccess(result)).toBe(true);
  }),
);

it.effect('leaves mailto destinations alone', () =>
  Effect.gen(function* () {
    const result = yield* Effect.result(loadExample('[mail](mailto:a@example.com)'));
    expect(Result.isSuccess(result)).toBe(true);
  }),
);

it.effect('does not substitute checkout files for skill relative paths', () =>
  Effect.gen(function* () {
    const result = yield* Effect.result(loadExample('[look](playbooks/look.md)'));
    expect(Result.isFailure(result)).toBe(true);
  }),
);

it.effect('supports nested parent links when their intermediate folders ship', () =>
  Effect.gen(function* () {
    const body = '[leaf](nested/../leaf.md) [helper](nested/helper.md)';
    const result = yield* Effect.result(loadExample('[look](../../playbooks/look.md)', body));
    expect(Result.isSuccess(result)).toBe(true);
  }),
);

it.effect('rejects file paths ending in a directory marker', () =>
  Effect.gen(function* () {
    const entry = yield* Effect.result(loadExample('[x](../../playbooks/look.md/.)'));
    expect(Result.isFailure(entry)).toBe(true);

    const nested = yield* Effect.result(
      loadExample('[x](../../playbooks/look.md)', '[y](leaf.md/.)'),
    );

    expect(Result.isFailure(nested)).toBe(true);
  }),
);

it.effect('keeps filename entities separate from heading fragments', () =>
  Effect.gen(function* () {
    const { bundle } = yield* loadExample('[x](../../playbooks/fix&#45;bug.md#section)');
    expect(bundle['SKILL.md']).toContain('[x](playbooks/fix-bug.md#section)');
    expect(bundle['playbooks/fix-bug.md']).toBe('leaf');
  }),
);

it.effect('refuses embedded HTML references before writing a bundle', () =>
  Effect.gen(function* () {
    for (const body of [
      '<meta http-equiv="refresh" content="0; url=../../x.md">',
      '<body background="../../x">',
      '<html manifest="../../x">',
      '<frame src="../../x">',
      '<div style="background:url(../../x)">',
      '<style>p{background:url(../../x)}</style>',
      '<iframe srcdoc="relative">',
      '<a ping="../../x">',
      '<details>\n[x](../../x.md)\n</details>',
    ]) {
      const result = yield* Effect.result(loadExample(body));
      expect(Result.isFailure(result)).toBe(true);
    }
  }),
);

it.effect('includes nested local HTML anchors without rewriting their text', () =>
  Effect.gen(function* () {
    const playbook = '<a href="../principles/note.md#here">Note</a>';
    const result = yield* Effect.result(loadExample('[x](../../playbooks/look.md)', playbook));
    expect(Result.isSuccess(result)).toBe(true);
    const { bundle } = Result.getOrThrow(result);
    expect(bundle['playbooks/look.md']).toBe(playbook);
    expect(bundle['principles/note.md']).toBe('leaf');
  }),
);

it('stages both links without changing example text', () => {
  const source =
    '[diagnosis](../../playbooks/diagnose.md) [verify](../../playbooks/verify.md) ../../playbooks/';

  expect(installedEntry(source).text).toBe(
    '[diagnosis](playbooks/diagnose.md) [verify](playbooks/verify.md) ../../playbooks/',
  );
});

it('stages shared principles in other suites', () => {
  expect(installedEntry('[guard](../../principles/guard.md)').text).toBe(
    '[guard](principles/guard.md)',
  );
});

it('rewrites reference definitions and preserves examples', () => {
  const example = '```md\n[demo](../../playbooks/example.md)\n```\n';
  const source = example + '[guide][ref]\n\n[ref]: ../../playbooks/look.md';
  expect(installedEntry(source).text).toBe(example + '[guide][ref]\n\n[ref]: playbooks/look.md');
});
