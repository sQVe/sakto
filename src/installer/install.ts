import { createHash } from 'node:crypto';

import { Console, Effect, FileSystem, Path, Schema } from 'effect';

import { checkKeys } from '../checkKeys.ts';
import { bundleSkill, readSource, guidancePath } from '../guidance.ts';
import { changes, conflictsFor, skillName } from './plan.ts';

interface Write {
  target: string;
  previous: string | undefined;
  text: string | undefined;
}

interface Options {
  destination: string;
  dryRun: boolean;
  skills: readonly string[];
}

class InstallationError extends Schema.TaggedError<
  InstallationError,
  { readonly brand: unique symbol }
>()('InstallationError', {
  message: Schema.String,
}) {}

const fail = (message: string) => new InstallationError({ message });

const checksum = (contents: string | Uint8Array) =>
  createHash('sha256').update(contents).digest('hex');

const manifestSchema = Schema.Struct({
  version: Schema.Literal(1),
  skills: Schema.Record(
    Schema.String,
    Schema.Record(Schema.String, Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u))),
  ),
});

const decode = Schema.decodeEffect(Schema.fromJsonString(manifestSchema), {
  onExcessProperty: 'error',
});

const inspect = Effect.fn('inspect')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parents: string[] = [];

  for (
    let parent = path.dirname(target);
    parent !== path.dirname(parent);
    parent = path.dirname(parent)
  ) {
    parents.unshift(parent);
  }

  for (const item of [...parents, target]) {
    const info = yield* files
      .lstat(item)
      .pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.undefined));

    if (!info) {
      return undefined;
    }

    if (item === target) {
      return info.type;
    }

    if (info.type !== 'Directory') {
      return yield* fail('Expected a directory without links: ' + item);
    }
  }

  return undefined;
});

const readManifest = Effect.fn('readManifest')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;
  const kind = yield* inspect(target);
  const ownership = new Map<string, Record<string, string>>();

  if (!kind) {
    return { ownership, original: undefined };
  }

  if (kind !== 'File') {
    return yield* fail('Expected a regular file: ' + target);
  }

  const original = yield* files.readFile(target);
  const contents = new TextDecoder().decode(original);

  const input = yield* Effect.try({
    try: () => checkKeys(contents),
    catch: () => fail('Repeated ownership key in ' + target),
  });

  const manifest = yield* decode(input).pipe(
    Effect.mapError(() => fail('Invalid ownership manifest: ' + target)),
  );

  for (const [name, entries] of Object.entries(manifest.skills)) {
    if (!skillName.test(name)) {
      return yield* fail('Invalid skill in ' + target);
    }

    if (!Object.hasOwn(entries, 'SKILL.md')) {
      return yield* fail('Missing SKILL.md record in ' + target);
    }

    for (const file of Object.keys(entries)) {
      if (file !== 'SKILL.md' && !guidancePath(file)) {
        return yield* fail('Invalid file in ' + target + ': ' + file);
      }
    }

    ownership.set(name, entries);
  }

  return { ownership, original };
});

const fingerprint = Effect.fn('fingerprint')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;
  const kind = yield* inspect(target);

  if (!kind) {
    return undefined;
  }

  if (kind !== 'File') {
    return 'conflict';
  }

  return checksum(yield* files.readFile(target));
});

const apply = Effect.fn('apply')(function* ({ target, previous, text }: Write) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = path.dirname(target);
  const observed = yield* fingerprint(target);

  if (observed !== previous) {
    return yield* fail('Changed during installation: ' + target);
  }

  if (text === undefined) {
    return yield* files.remove(target);
  }

  if (previous === undefined) {
    yield* files.makeDirectory(directory, { recursive: true });

    return yield* files.writeFileString(target, text, { flag: 'wx' });
  }

  const temporary = yield* files.makeTempFileScoped({ directory });

  yield* files.writeFileString(temporary, text);

  return yield* files.rename(temporary, target);
});

const planSkill = Effect.fn('planSkill')(function* (
  directory: string,
  bundle: Record<string, string>,
  previous: Record<string, string>,
) {
  const path = yield* Path.Path;
  const desired: Record<string, string> = {};
  const observed = new Map<string, string | undefined>();

  for (const [file, text] of Object.entries(bundle)) {
    desired[file] = checksum(text);
  }

  for (const file of new Set([...Object.keys(previous), ...Object.keys(desired)])) {
    const actual = yield* fingerprint(path.join(directory, file));

    observed.set(file, actual);
  }

  const conflicts = conflictsFor(previous, desired, observed).map((file) =>
    path.join(directory, file),
  );

  const writes = changes(previous, desired).map((file) => ({
    target: path.join(directory, file),
    previous: previous[file],
    text: bundle[file],
  }));

  return { desired, conflicts, writes };
});

const discover = Effect.fn('discover')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = path.join(root, 'skills');
  const entries = yield* files.readDirectoryEntries(directory);
  const names: string[] = [];

  for (const entry of entries) {
    if (entry.type === 'SymbolicLink') {
      return yield* fail('Linked skill directory: ' + entry.name);
    }

    if (entry.type !== 'Directory') {
      continue;
    }

    const kind = yield* inspect(path.join(directory, entry.name, 'SKILL.md'));

    if (kind !== undefined) {
      names.push(entry.name);
    }
  }

  return names;
});

const resolveDestination = Effect.fn('resolveDestination')(function* (input: string) {
  const path = yield* Path.Path;
  const { root } = path.parse(input);
  const parts = input.slice(root.length).split(path.sep);
  let directory = path.resolve(root);

  for (const part of parts) {
    if (!part || part === '.') {
      continue;
    }

    directory = path.resolve(directory, part);
    const kind = yield* inspect(directory);

    if (kind !== undefined && kind !== 'Directory') {
      return yield* fail('Expected a directory without links: ' + directory);
    }
  }

  return directory;
});

const prepare = Effect.fn('prepare')(function* (options: Options) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* files.realPath('.');
  const destination = yield* resolveDestination(options.destination);
  const selection = options.skills.length === 0 ? yield* discover(root) : options.skills;
  const manifest = path.resolve(destination, '.sakto.json');
  const { ownership, original } = yield* readManifest(manifest);
  const writes: Write[] = [];
  const conflicts: string[] = [];
  const report: string[] = [];

  for (const name of new Set(selection)) {
    if (!skillName.test(name)) {
      return yield* fail('Invalid skill name: ' + name);
    }

    const sourceKind = yield* inspect(path.join(root, 'skills', name, 'SKILL.md'));

    if (sourceKind === undefined) {
      return yield* fail('Unknown skill: ' + name);
    }

    const directory = path.resolve(destination, name);
    const previous = ownership.get(name);
    const kind = yield* inspect(directory);
    const expected = previous ? 'Directory' : undefined;

    if (kind !== expected) {
      conflicts.push(directory);

      continue;
    }

    const { bundle } = yield* bundleSkill(name, (source) => readSource(root, source));
    const plan = yield* planSkill(directory, bundle, previous ?? {});

    ownership.set(name, plan.desired);
    writes.push(...plan.writes);
    conflicts.push(...plan.conflicts);
    const action = previous ? 'update' : 'add';
    const label = plan.writes.length === 0 ? 'unchanged' : action;

    report.push(label + ' ' + name);
  }

  if (conflicts.length > 0) {
    return yield* fail(
      'Installation conflicts. Resolve these paths or select other skills:\n' +
        conflicts.join('\n') +
        '\nNo files changed.',
    );
  }

  return { writes, manifest, original, ownership, report };
});

export const install = Effect.fn('install')(function* (options: Options) {
  const { writes, manifest, original, ownership, report } = yield* prepare(options);

  if (options.dryRun) {
    yield* Console.log('Dry run. No files written.');
  } else if (writes.length > 0) {
    const text =
      JSON.stringify({ version: 1, skills: Object.fromEntries(ownership) }, null, 2) + '\n';

    const previous = original === undefined ? undefined : checksum(original);

    for (const write of writes) {
      yield* apply(write);
    }

    yield* apply({ target: manifest, text, previous });
  }

  return yield* Console.log(report.join('\n'));
});
