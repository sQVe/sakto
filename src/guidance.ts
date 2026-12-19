import { posix } from 'node:path';

import { Effect, FileSystem, Path, Schema, Result } from 'effect';
import { Skill } from 'effect/ai';
import { parse, postprocess, preprocess } from 'micromark';
import { decodeString } from 'micromark-util-decode-string';

import { external, htmlLinks } from './htmlLinks.ts';

class InvalidGuidance extends Schema.TaggedError<
  InvalidGuidance,
  { readonly brand: unique symbol }
>()('InvalidGuidance', {
  message: Schema.String,
}) {}

export const guidancePath = (path: string): boolean =>
  /^(?:playbooks|principles)\/(?:(?!\.{1,2}\/)[\w.-]+\/)*[\w.-]+\.md$/u.test(path);

const invalid = (message: string) => Result.fail(new InvalidGuidance({ message }));

const resolveLink = (target: string, url: string) => {
  const entry = target === 'SKILL.md';

  if (entry && !url.startsWith('../../')) {
    return invalid('Unsupported guidance link in ' + target + ': ' + url);
  }

  const local = entry ? url.slice('../../'.length) : url;

  if (posix.isAbsolute(local)) {
    return invalid('Absolute guidance link: ' + local);
  }

  if (!local.endsWith('.md') || local.includes('\\')) {
    return invalid('Invalid guidance file: ' + url);
  }

  const link = entry ? posix.normalize(local) : local;
  const parent = posix.dirname(target);
  const resolved = posix.join(parent, link);

  if (!guidancePath(resolved)) {
    return invalid('Unsupported guidance link in ' + target + ': ' + url);
  }

  const original = entry && local !== link ? local : undefined;

  return Result.succeed({ link, resolved, original });
};

const destination = (raw: string) => {
  const [url = ''] = decodeString(raw).split('#');

  if (!url || external(url)) {
    return undefined;
  }

  let suffix = '';

  for (const match of raw.matchAll(/&#(?:[0-9]+|x[\da-f]+);|&num;|#/giu)) {
    if (decodeString(match[0]) === '#') {
      suffix = raw.slice(match.index);

      break;
    }
  }

  return { url, suffix };
};

const collect = (source: string, target: string) => {
  const chunks = preprocess()(source, undefined, true);
  const document = parse().document().write(chunks);
  const targets = [];

  for (const [action, token] of postprocess(document)) {
    if (action !== 'enter') {
      continue;
    }

    const { type, start, end } = token;
    const raw = source.slice(start.offset, end.offset);

    if (type === 'htmlText' || type === 'htmlFlow') {
      const urls = htmlLinks(raw, target === 'SKILL.md');

      if (!urls) {
        return invalid('Unsupported HTML link in ' + target + ': ' + raw);
      }

      for (const url of urls) {
        const [file = ''] = url.split('#');

        targets.push({ url: file, start: start.offset, end: end.offset, suffix: '' });
      }

      continue;
    }

    if (type !== 'resourceDestinationString' && type !== 'definitionDestinationString') {
      continue;
    }

    const parsed = destination(raw);

    if (parsed) {
      targets.push({ ...parsed, start: start.offset, end: end.offset });
    }
  }

  return Result.succeed(targets);
};

export const resolveDocument = (
  source: string,
  target: string,
): Result.Result<
  { text: string; links: { link: string; resolved: string; original: string | undefined }[] },
  InvalidGuidance
> => {
  const targets = collect(source, target);

  if (Result.isFailure(targets)) {
    return Result.fail(targets.failure);
  }

  const links = [];
  let text = '';
  let offset = 0;

  for (const { url, start, end, suffix } of targets.success) {
    const result = resolveLink(target, url);

    if (Result.isFailure(result)) {
      return Result.fail(result.failure);
    }

    links.push(result.success);

    if (target === 'SKILL.md') {
      text += source.slice(offset, start) + result.success.link + suffix;
      offset = end;
    }
  }

  text += source.slice(offset);

  return Result.succeed({ text, links });
};

export const readSource = Effect.fn('readSource')(function* (root: string, source: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.resolve(root, source);

  if (source.split('/').includes('..')) {
    let directory = root;

    for (const part of source.split('/').slice(0, -1)) {
      directory = path.resolve(directory, part);

      const info = yield* files
        .lstat(directory)
        .pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.undefined));

      if (info?.type !== 'Directory') {
        return yield* new InvalidGuidance({ message: 'Missing or linked directory in ' + source });
      }
    }
  }

  const actual = yield* files.realPath(target);

  const info = yield* files.stat(actual);

  if (actual !== target || info.type !== 'File') {
    return yield* new InvalidGuidance({
      message: 'Linked guidance must be a regular file: ' + source,
    });
  }

  return yield* files.readFileString(actual);
});

const traversedFolders = (parent: string, link: string) => {
  const folders: string[] = [];
  let directory = parent;

  for (const part of link.split('/')) {
    if (part === '..' && directory !== '.') {
      folders.push(directory + '/');
    }

    directory = posix.join(directory, part);
  }

  return folders;
};

export const bundleSkill = Effect.fn('bundleSkill')(function* <Failure, Services>(
  name: string,
  read: (source: string) => Effect.Effect<string, Failure, Services>,
) {
  const bundle: Record<string, string> = {};
  const pending = new Set(['SKILL.md']);
  const required = new Set<string>();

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

    for (const { original, resolved, link } of installed.links) {
      if (original !== undefined) {
        yield* read(original);
      }

      const parent = posix.dirname(target);

      for (const folder of traversedFolders(parent, link)) {
        required.add(folder);
      }

      pending.add(resolved);
    }
  }

  const paths = Object.keys(bundle);

  for (const folder of required) {
    if (!paths.some((file) => file.startsWith(folder))) {
      return yield* new InvalidGuidance({ message: 'Missing guidance directory: ' + folder });
    }
  }

  const skill = yield* Skill.fromFiles(bundle);

  if (skill.frontmatter.name !== name) {
    return yield* new InvalidGuidance({ message: 'Unexpected skill name' });
  }

  return { bundle, description: skill.frontmatter.description };
});
