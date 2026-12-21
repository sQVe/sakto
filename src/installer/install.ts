import { Console, Effect, FileSystem, Path, Result, Schema } from 'effect';

import { checkKeys } from '../checkKeys.ts';
import { bundleSkill, readSource } from '../guidance.ts';
import { decodeManifest, isNewerManifest, manifestVersion, skillName } from './manifest.ts';
import { checksum, planSkill } from './plan.ts';

interface Write {
  target: string;
  previous: string | undefined;
  text: string | undefined;
}

interface Options {
  destination: string;
  dryRun: boolean;
  // An empty list selects every skill in the checkout.
  skills: readonly string[] | 'installed';
}

class InstallationError extends Schema.TaggedError<
  InstallationError,
  { readonly brand: unique symbol }
>()('InstallationError', {
  message: Schema.String,
}) {}

const fail = (message: string) => new InstallationError({ message });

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
    return { ownership, original: undefined, all: false };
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

  const manifest = yield* decodeManifest(input).pipe(
    Effect.mapError((error) =>
      isNewerManifest(input)
        ? fail('A newer sakto wrote ' + target + '. Update this checkout, then run it again.')
        : fail('Invalid ownership manifest: ' + target + ' ' + error.message),
    ),
  );

  for (const [name, entries] of Object.entries(manifest.skills)) {
    ownership.set(name, entries);
  }

  return { ownership, original, all: manifest.all };
});

const fingerprint = Effect.fn('fingerprint')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;
  const kind = yield* inspect(target);

  if (!kind) {
    return undefined;
  }

  if (kind !== 'File') {
    return null;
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

// Releasing a reservation removes only a folder it finds empty, and leaves files and links alone.
export const release = Effect.fn('release')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const info = yield* files.lstat(directory);

  if (info.type === 'Directory' && (yield* files.readDirectory(directory)).length === 0) {
    yield* files.remove(directory);
  }
});

// Planning saw no folder for a new skill. Creating each one exclusively keeps another tool's folder,
// made since then, from receiving this bundle.
export const reserve = Effect.fn('reserve')(function* (
  destination: string,
  directories: readonly string[],
) {
  const files = yield* FileSystem.FileSystem;
  const reserved: string[] = [];

  for (const directory of directories) {
    if ((yield* inspect(directory)) !== undefined) {
      return yield* fail('Changed during installation: ' + directory);
    }
  }

  if (directories.length > 0) {
    yield* files.makeDirectory(destination, { recursive: true });
  }

  const claim = Effect.fn('claim')(function* () {
    for (const directory of directories) {
      yield* files
        .makeDirectory(directory)
        .pipe(
          Effect.catchReason('PlatformError', 'AlreadyExists', () =>
            Effect.fail(fail('Changed during installation: ' + directory)),
          ),
        );

      reserved.push(directory);
    }

    return reserved;
  });

  return yield* claim().pipe(
    Effect.onError(() =>
      Effect.forEach(reserved, (directory) => Effect.ignore(release(directory))),
    ),
  );
});

const observe = Effect.fn('observe')(function* (
  directory: string,
  previous: Record<string, string> | undefined,
  bundle: Record<string, string>,
) {
  const path = yield* Path.Path;
  const kind = yield* inspect(directory);
  const observed = new Map<string, string | null | undefined>();

  if (kind === 'Directory' && previous !== undefined) {
    for (const file of new Set([...Object.keys(previous), ...Object.keys(bundle)])) {
      const actual = yield* fingerprint(path.join(directory, file));

      observed.set(file, actual);
    }
  }

  return planSkill(kind, previous, bundle, observed);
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

const select = Effect.fn('select')(function* (
  root: string,
  destination: string,
  requested: Options['skills'],
  ownership: ReadonlyMap<string, unknown>,
  followedAll: boolean,
  report: string[],
) {
  if (requested !== 'installed') {
    const all = followedAll || requested.length === 0;
    const added: string[] = [];

    return {
      all,
      added,
      selection: requested.length === 0 ? yield* discover(root) : requested,
    };
  }

  const available = yield* discover(root);
  const installed = [...ownership.keys()];
  const path = yield* Path.Path;
  const added: string[] = [];

  for (const name of followedAll ? available.filter((skill) => !ownership.has(skill)) : []) {
    if ((yield* inspect(path.join(destination, name))) === undefined) {
      added.push(name);
    } else {
      report.push('skipped ' + name + ': the folder holds another ' + name);
    }
  }

  for (const name of followedAll ? [] : available.filter((skill) => !ownership.has(skill))) {
    report.push(
      'skipped ' +
        name +
        ': not installed here. Run sakto install -d "' +
        destination +
        '" ' +
        name +
        ' to add it',
    );
  }

  for (const missing of installed.filter((name) => !available.includes(name))) {
    report.push('skipped ' + missing + ': not in this checkout');
  }

  return {
    all: followedAll,
    added,
    selection: [...installed.filter((name) => available.includes(name)), ...added],
  };
});

const prepare = Effect.fn('prepare')(function* (options: Options) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* files.realPath('.');
  const destination = yield* resolveDestination(options.destination);
  const manifest = path.resolve(destination, '.sakto.json');
  const { ownership, original, all: followedAll } = yield* readManifest(manifest);
  const writes: Write[] = [];
  const conflicts: string[] = [];
  const report: string[] = [];
  const reservations: string[] = [];

  const { selection, all, added } = yield* select(
    root,
    destination,
    options.skills,
    ownership,
    followedAll,
    report,
  );

  for (const input of new Set(selection)) {
    const name = yield* Schema.decodeEffect(skillName)(input).pipe(
      Effect.mapError(() => fail('Invalid skill name: ' + input)),
    );

    const sourceKind = yield* inspect(path.join(root, 'skills', name, 'SKILL.md'));

    if (sourceKind === undefined) {
      return yield* fail('Unknown skill: ' + name);
    }

    const directory = path.resolve(destination, name);
    const previous = ownership.get(name);
    const bundled = yield* Effect.result(bundleSkill(name, (source) => readSource(root, source)));

    if (Result.isFailure(bundled)) {
      if (!added.includes(name)) {
        return yield* bundled.failure;
      }

      report.push('skipped ' + name + ': its source in this checkout is invalid');

      continue;
    }

    const { bundle } = bundled.success;
    const plan = yield* observe(directory, previous, bundle);

    if (plan.action === 'conflict') {
      for (const file of plan.paths) {
        conflicts.push(path.join(directory, file));
      }

      continue;
    }

    ownership.set(name, plan.desired);

    if (plan.action === 'add') {
      reservations.push(directory);
    }

    for (const write of plan.writes) {
      writes.push({
        target: path.join(directory, write.file),
        previous: write.previous,
        text: write.text,
      });
    }

    report.push(plan.action + ' ' + name);
  }

  if (conflicts.length > 0) {
    return yield* fail(
      'Installation conflicts. Resolve these paths or select other skills:\n' +
        conflicts.join('\n') +
        '\nNo files changed.',
    );
  }

  return {
    writes,
    manifest,
    original,
    ownership,
    report,
    all,
    changedAll: all !== followedAll,
    destination,
    reservations,
  };
});

export const install = Effect.fn('install')(function* (options: Options) {
  const {
    writes,
    manifest,
    original,
    ownership,
    report,
    all,
    changedAll,
    destination,
    reservations,
  } = yield* prepare(options);

  if (changedAll && original !== undefined) {
    report.push('follow every skill');
  }

  if (options.dryRun) {
    yield* Console.log('Dry run. No files written.');
  } else if (writes.length > 0 || changedAll) {
    const text =
      JSON.stringify(
        { version: manifestVersion, all, skills: Object.fromEntries(ownership) },
        null,
        2,
      ) + '\n';

    const previous = original === undefined ? undefined : checksum(original);

    yield* reserve(destination, reservations);

    for (const write of writes) {
      yield* apply(write);
    }

    yield* apply({ target: manifest, text, previous });
  }

  return yield* Console.log(report.join('\n'));
});
