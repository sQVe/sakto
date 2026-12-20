import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Result } from 'effect';
import { expect } from 'vitest';

import { bundleSkill, resolveDocument, readSource } from './guidance.ts';

const installedEntry = (source: string) => Result.getOrThrow(resolveDocument(source, 'SKILL.md'));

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

const loadExample = (body: string, playbook = 'leaf') =>
  bundleSkill('inspect', (name) => {
    if (name === 'skills/inspect/SKILL.md') {
      return Effect.succeed('---\nname: inspect\ndescription: Check.\n---\n' + body);
    }

    const text = name === 'playbooks/look.md' ? playbook : 'leaf';

    return Effect.succeed(text);
  });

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

it('rejects unsupported link forms with an inline example', () => {
  for (const source of [
    '<file:///missing.md>',
    '[guide][ref]\n\n[ref]: ../../playbooks/look.md',
    '![image](../../playbooks/look.md)',
    '[link](<../../playbooks/look.md>)',
    '[link]()',
    '[link](../../playbooks/./look.md)',
    '[link](../../playbooks//look.md)',
    '[link](../../playbooks/l%6Fok.md)',
    '[link](../../playbooks/look.md "title")',
  ]) {
    const result = resolveDocument(source, 'SKILL.md');
    expect(Result.isFailure(result)).toBe(true);

    const error = Result.getOrThrow(Result.flip(result));
    expect(error.message).toContain('SKILL.md');
    expect(error.message).toContain('[verify](../../playbooks/verify.md)');
  }
});

it('preserves fragments, HTTPS and code examples when copying plain links', () => {
  const example = '`[demo](missing.md)`\n\n```md\n<a href="missing.md">\n```\n';
  const outside = '[docs](https://example.com/guide#topic) [here](#topic)';
  const result = installedEntry(example + '[look](../../playbooks/look.md#heading) ' + outside);

  expect(result).toEqual({
    text: example + '[look](playbooks/look.md#heading) ' + outside,
    links: ['playbooks/look.md'],
  });
});

it.each([
  '[x](../../playbooks/../principles/x.md#heading)',
  '[b](../../principles/a\\_b.md)',
  '[a](../../principles/x.md "](../../principles/x.md")',
  '[x](../../principles/a.md&#35;head)',
  '[x](../../playbooks/fix&#45;bug.md#section)',
  '[look](playbooks/look.md)',
  '[mail](mailto:a@example.com)',
  '[x](../../playbooks/look.md/.)',
  '<a href="../../missing.md">outside</a>',
  '<img srcset="../../x.png">',
  '<a xlink:href="../../x.md">',
  '<object data="../../x.md">',
  '<a href="https://example.com">guide</a>',
  '<!-- href="missing.md" -->',
])('rejects unsupported entry syntax %s', (source) => {
  const result = resolveDocument(source, 'SKILL.md');
  const error = Result.getOrThrow(Result.flip(result));
  expect(error.message).toContain('SKILL.md');
});

it.effect('rejects unsupported syntax in nested files', () =>
  Effect.gen(function* () {
    for (const body of [
      '[leaf](missing/../leaf.md)',
      '[leaf](nested/../leaf.md) [helper](nested/helper.md)',
      '[x](leaf.md/.)',
      '<a href="../principles/note.md#here">Note</a>',
      '[x](/absolute.md)',
      '[x](../../outside.md)',
    ]) {
      const result = yield* Effect.flip(loadExample('[look](../../playbooks/look.md)', body));
      expect(result.message).toContain('playbooks/look.md');
    }
  }),
);

it.effect('bundles every checkout skill with the same loader as the installer', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.realPath('.');
    const entries = yield* files.readDirectoryEntries(root + '/skills');
    const installed: string[] = [];

    for (const entry of entries) {
      if (entry.type !== 'Directory') {
        continue;
      }

      const source = 'skills/' + entry.name + '/SKILL.md';
      const exists = yield* files.exists(root + '/' + source);

      if (!exists) {
        continue;
      }

      const { bundle } = yield* bundleSkill(entry.name, (file) => readSource(root, file));
      expect(bundle['SKILL.md']).toBeTruthy();
      installed.push(entry.name);
    }

    expect(installed.length).toBeGreaterThan(0);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect('gives every checkout skill a case file', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.realPath('.');
    const entries = yield* files.readDirectoryEntries(root + '/skills');
    const skills = entries.filter((entry) => entry.type === 'Directory').map(({ name }) => name);
    const missing: string[] = [];

    for (const name of skills) {
      const source = 'verification/journeys/' + name + '.md';

      if (!(yield* files.exists(root + '/' + source))) {
        missing.push(source);
      }
    }

    expect(skills.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
