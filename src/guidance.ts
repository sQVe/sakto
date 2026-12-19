import { posix } from 'node:path';

import { Effect, FileSystem, Path, Schema } from 'effect';
import { Skill } from 'effect/ai';
import { parse, postprocess, preprocess } from 'micromark';
import { decodeString } from 'micromark-util-decode-string';

class InvalidGuidance extends Schema.TaggedError<
  InvalidGuidance,
  { readonly brand: unique symbol }
>()('InvalidGuidance', {
  message: Schema.String,
}) {}

export const guidancePath = (path: string): boolean =>
  /^(?:playbooks|principles)\/(?:(?!\.{1,2}\/)[\w.-]+\/)*[\w.-]+\.md$/u.test(path);

const destinations = (source: string) => {
  const chunks = preprocess()(source, undefined, true);
  const document = parse().document().write(chunks);
  const events = postprocess(document);
  const targets = [];

  for (const [action, token] of events) {
    if (action !== 'enter') {
      continue;
    }

    const { type, start, end } = token;
    const raw = source.slice(start.offset, end.offset);

    if (type === 'htmlText' || type === 'htmlFlow') {
      if (/\s(?:href|src)\s*=/iu.test(raw)) {
        targets.push({ start: start.offset, end: end.offset, url: raw });
      }

      continue;
    }

    if (type !== 'resourceDestinationString' && type !== 'definitionDestinationString') {
      continue;
    }

    const [url = ''] = decodeString(raw).split('#');

    if (url && !/^https?:/iu.test(url)) {
      targets.push({ start: start.offset, end: end.offset, url });
    }
  }

  return targets;
};

export const stage = (source: string, entry = true): { text: string; links: string[] } => {
  const links: string[] = [];
  let text = source;

  for (const { start, end, url } of destinations(source).toReversed()) {
    if (!entry || !url.startsWith('../../')) {
      links.unshift(url);

      continue;
    }

    const local = posix.normalize(url.slice('../../'.length));

    if (!guidancePath(local)) {
      links.unshift(url);

      continue;
    }

    const raw = source.slice(start, end);
    const fragment = raw.indexOf('#');
    const suffix = fragment === -1 ? '' : raw.slice(fragment);

    text = text.slice(0, start) + local + suffix + text.slice(end);
    links.unshift(local);
  }

  return { text, links };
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
  const path = yield* Path.Path;
  const bundle: Record<string, string> = {};
  const pending = new Set(['SKILL.md']);

  for (const target of pending) {
    const entry = target === 'SKILL.md';
    const source = entry ? 'skills/' + name + '/SKILL.md' : target;

    const text = yield* read(source);

    const installed = stage(text, entry);

    bundle[target] = installed.text;
    const parent = path.dirname(target);

    for (const link of installed.links) {
      if (path.isAbsolute(link)) {
        return yield* new InvalidGuidance({ message: 'Absolute guidance link: ' + link });
      }

      const belowParent = link.replace(/^(?:\.\.?\/)+/u, '');

      if (belowParent.split('/').includes('..')) {
        return yield* new InvalidGuidance({ message: 'Noncanonical guidance link: ' + link });
      }

      const resolved = path.join(parent, link);

      if (!guidancePath(resolved)) {
        return yield* new InvalidGuidance({
          message: 'Unsupported guidance link in ' + target + ': ' + link,
        });
      }

      pending.add(resolved);
    }
  }

  const skill = yield* Skill.fromFiles(bundle);

  if (skill.frontmatter.name !== name) {
    return yield* new InvalidGuidance({ message: 'Unexpected skill name' });
  }

  return { bundle, description: skill.frontmatter.description };
});
