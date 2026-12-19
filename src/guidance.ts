import { posix } from 'node:path';

import { Effect, FileSystem, Path, Schema, Result } from 'effect';
import { Skill } from 'effect/ai';
import { parse, postprocess, preprocess } from 'micromark';

class InvalidGuidance extends Schema.TaggedError<
  InvalidGuidance,
  { readonly brand: unique symbol }
>()('InvalidGuidance', {
  message: Schema.String,
}) {}

export const guidancePath = (path: string): boolean =>
  /^(?:playbooks|principles)\/(?:(?!\.{1,2}\/)[\w.-]+\/)*[\w.-]+\.md$/u.test(path);

const unsupported = new Set(['htmlText', 'htmlFlow', 'image', 'definition', 'autolink']);

const invalid = (target: string, value: string) => {
  const example = target === 'SKILL.md' ? '[verify](../../playbooks/verify.md)' : '[note](note.md)';
  const reason = value.startsWith('/') ? 'Absolute guidance link' : 'Unsupported guidance link';

  return Result.fail(
    new InvalidGuidance({
      message:
        reason + ' in ' + target + ': ' + value + '. Use an inline link like ' + example + '.',
    }),
  );
};

const localFile = (target: string, destination: string) => {
  const [file = '', fragment, ...extra] = destination.split('#');

  if (extra.length > 0) {
    return undefined;
  }

  if (fragment !== undefined && !/^[\w-]+$/u.test(fragment)) {
    return undefined;
  }

  if (posix.isAbsolute(file) || posix.normalize(file) !== file) {
    return undefined;
  }

  if (target === 'SKILL.md') {
    if (!file.startsWith('../../')) {
      return undefined;
    }

    return file.slice('../../'.length);
  }

  return posix.join(posix.dirname(target), file);
};

export const resolveDocument = (
  source: string,
  target: string,
): Result.Result<{ text: string; links: string[] }, InvalidGuidance> => {
  const chunks = preprocess()(source, undefined, true);
  const document = parse().document().write(chunks);
  const links: string[] = [];
  let text = '';
  let offset = 0;

  for (const [action, token] of postprocess(document)) {
    if (action !== 'enter') {
      continue;
    }

    if (unsupported.has(token.type)) {
      return invalid(target, 'line ' + token.start.line);
    }

    if (token.type !== 'resource') {
      continue;
    }

    const start = token.start.offset + 1;
    const destination = source.slice(start, token.end.offset - 1);

    if (/^https:\/\/[^\s<>]+$/u.test(destination) || /^#[\w-]+$/u.test(destination)) {
      continue;
    }

    const resolved = localFile(target, destination);

    if (resolved === undefined || !guidancePath(resolved)) {
      return invalid(target, destination);
    }

    links.push(resolved);

    if (target === 'SKILL.md') {
      text += source.slice(offset, start);
      offset = start + '../../'.length;
    }
  }

  return Result.succeed({ text: text + source.slice(offset), links });
};

export const readSource = Effect.fn('readSource')(function* (root: string, source: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.resolve(root, source);

  const actual = yield* files.realPath(target);

  const info = yield* files.stat(actual);

  if (actual !== target || info.type !== 'File') {
    return yield* new InvalidGuidance({
      message: 'Linked guidance must be a regular file: ' + source,
    });
  }

  return yield* files.readFileString(actual);
});

export const bundleSkill = Effect.fn('bundleSkill')(function* <Failure, Services>(
  name: string,
  read: (source: string) => Effect.Effect<string, Failure, Services>,
) {
  const bundle: Record<string, string> = {};
  const pending = new Set(['SKILL.md']);

  for (const target of pending) {
    const entry = target === 'SKILL.md';
    const source = entry ? 'skills/' + name + '/SKILL.md' : target;

    const text = yield* read(source);

    const result = resolveDocument(text, target);

    if (Result.isFailure(result)) {
      return yield* result.failure;
    }

    const installed = result.success;

    bundle[target] = installed.text;

    for (const link of installed.links) {
      pending.add(link);
    }
  }

  const skill = yield* Skill.fromFiles(bundle);

  if (skill.frontmatter.name !== name) {
    return yield* new InvalidGuidance({ message: 'Unexpected skill name' });
  }

  return { bundle, description: skill.frontmatter.description };
});
