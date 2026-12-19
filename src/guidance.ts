import { Effect, FileSystem, Path, Schema } from 'effect';
import { Skill } from 'effect/ai';
import { fromMarkdown } from 'mdast-util-from-markdown';

class InvalidGuidance extends Schema.TaggedError<
  InvalidGuidance,
  { readonly brand: unique symbol }
>()('InvalidGuidance', {
  message: Schema.String,
}) {}

const guidancePath = (path: string): boolean =>
  /^(?:playbooks|principles)\/[\w./-]+\.md$/u.test(path);

const findDestinations = (source: string) => {
  const tree = fromMarkdown(source);
  const destinations = [];

  const nodes = [...tree.children];

  for (const node of nodes) {
    if ('children' in node) {
      nodes.push(...node.children);
    }

    if (node.type !== 'link' && node.type !== 'definition' && node.type !== 'image') {
      continue;
    }

    const [url = ''] = node.url.split('#');

    if (url && !/^https?:/u.test(url)) {
      destinations.push({ node, url });
    }
  }

  return destinations;
};

export const stage = (source: string, entry = true): { text: string; links: string[] } => {
  const links: string[] = [];
  const edits: number[] = [];

  for (const { node, url } of findDestinations(source)) {
    const local = url.slice('../../'.length);

    if (!entry || !url.startsWith('../../') || !guidancePath(local)) {
      links.push(url);

      continue;
    }

    const start = node.position?.start.offset ?? 0;
    const end = node.position?.end.offset;
    const raw = source.slice(start, end);
    const destination = node.type === 'definition' ? raw.indexOf(']:') : raw.lastIndexOf('](');
    const offset = raw.indexOf(url, destination);

    if (offset === -1) {
      links.push(url);

      continue;
    }

    edits.push(start + offset);
    links.push(local);
  }

  let text = source;

  for (const offset of edits.toSorted((a, b) => b - a)) {
    text = text.slice(0, offset) + text.slice(offset + '../../'.length);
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
