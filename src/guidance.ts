import { posix } from 'node:path';

import { Effect, FileSystem, Path, Schema } from 'effect';
import { Skill } from 'effect/ai';
import { parse, postprocess, preprocess } from 'micromark';
import { decodeString } from 'micromark-util-decode-string';
import { parseFragment } from 'parse5';

class InvalidGuidance extends Schema.TaggedError<
  InvalidGuidance,
  { readonly brand: unique symbol }
>()('InvalidGuidance', {
  message: Schema.String,
}) {}

export const guidancePath = (path: string): boolean =>
  /^(?:playbooks|principles)\/(?:(?!\.{1,2}\/)[\w.-]+\/)*[\w.-]+\.md$/u.test(path);

const external = (url: string) => /^(?:https?:|mailto:|tel:|#)/iu.test(url);

const attributes = new Set([
  'href',
  'src',
  'xlink:href',
  'data',
  'poster',
  'action',
  'formaction',
  'cite',
  'background',
  'longdesc',
  'usemap',
  'manifest',
]);

const localAttribute = ({ name, value }: { name: string; value: string }) => {
  if (name === 'srcset' || name === 'imagesrcset') {
    const candidates = value.split(',');

    return candidates.some((candidate) => !external(candidate.trim()));
  }

  return attributes.has(name) && !external(value.trim());
};

const hasLocalHtmlLink = (raw: string) => {
  const nodes = parseFragment(raw).childNodes;

  for (const node of nodes) {
    if (!('attrs' in node)) {
      continue;
    }

    nodes.push(...node.childNodes);

    if ('content' in node) {
      nodes.push(...node.content.childNodes);
    }

    if (node.attrs.some(localAttribute)) {
      return true;
    }
  }

  return false;
};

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
      if (hasLocalHtmlLink(raw)) {
        targets.push({ start: start.offset, end: end.offset, url: raw });
      }

      continue;
    }

    if (type !== 'resourceDestinationString' && type !== 'definitionDestinationString') {
      continue;
    }

    const [url = ''] = decodeString(raw).split('#');

    if (url && !external(url)) {
      targets.push({ start: start.offset, end: end.offset, url });
    }
  }

  return targets;
};

const stageDocument = (source: string, entry: boolean) => {
  const targets = destinations(source);
  const links: string[] = [];
  let text = source;

  for (const { start, end, url } of targets.toReversed()) {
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
    const fragment = raw.search(/&#(?:0*35|x0*23);|&num;|#/iu);
    const suffix = fragment === -1 ? '' : raw.slice(fragment);

    text = text.slice(0, start) + local + suffix + text.slice(end);
    links.unshift(local);
  }

  return { text, links, targets };
};

export const stage = (source: string, entry = true): { text: string; links: string[] } => {
  const { text, links } = stageDocument(source, entry);

  return { text, links };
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

const resolveLink = Effect.fn('resolveLink')(function* (target: string, url: string) {
  const path = yield* Path.Path;
  const parent = path.dirname(target);
  const entry = target === 'SKILL.md';

  if (entry && !url.startsWith('../../')) {
    return yield* new InvalidGuidance({
      message: 'Unsupported guidance link in ' + target + ': ' + url,
    });
  }

  const local = entry ? url.slice('../../'.length) : url;
  const link = entry ? posix.normalize(local) : local;

  if (path.isAbsolute(link)) {
    return yield* new InvalidGuidance({ message: 'Absolute guidance link: ' + link });
  }

  const resolved = path.join(parent, link);

  if (!guidancePath(resolved)) {
    return yield* new InvalidGuidance({
      message: 'Unsupported guidance link in ' + target + ': ' + link,
    });
  }

  if (entry && local !== link) {
    return { resolved, link, original: local };
  }

  return { resolved, link, original: undefined };
});

export const bundleSkill = Effect.fn('bundleSkill')(function* <Failure, Services>(
  name: string,
  read: (source: string) => Effect.Effect<string, Failure, Services>,
) {
  const path = yield* Path.Path;
  const bundle: Record<string, string> = {};
  const pending = new Set(['SKILL.md']);
  const required = new Set<string>();

  for (const target of pending) {
    const entry = target === 'SKILL.md';
    const source = entry ? 'skills/' + name + '/SKILL.md' : target;

    const text = yield* read(source);

    const installed = stageDocument(text, entry);

    bundle[target] = installed.text;
    const parent = path.dirname(target);

    for (const { url } of installed.targets) {
      const { resolved, link, original } = yield* resolveLink(target, url);

      if (original !== undefined) {
        yield* read(original);
      }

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
