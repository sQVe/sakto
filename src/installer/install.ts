import { Console, Effect, FileSystem, Path, Schema } from 'effect';

import { checkKeys } from '../checkKeys.ts';
import { bundleSkill, readSource } from '../guidance.ts';
import { decodeManifest, isNewerManifest, manifestVersion, skillName } from './manifest.ts';
import { checksum, planRemoval, planSkill } from './plan.ts';

interface Write {
  target: string;
  previous: string | undefined;
  text: string | undefined;
}

interface Options {
  destination: string;
  dryRun: boolean;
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

export const readManifest = Effect.fn('readManifest')(function* (target: string) {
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

  const manifest = yield* decodeManifest(input).pipe(
    Effect.mapError((error) =>
      isNewerManifest(input)
        ? fail('A newer sakto wrote ' + target + '. Update this checkout, then run it again.')
        : fail('Invalid ownership manifest: ' + target + ' ' + error.message),
    ),
  );

  for (const [name, entries] of Object.entries(manifest)) {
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

// A parent swapped for a link since planning fails the check instead of being followed.
const releaseChecked = Effect.fn('releaseChecked')(function* (directory: string) {
  if ((yield* inspect(directory)) === 'Directory') {
    yield* release(directory);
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

const fingerprints = Effect.fn('fingerprints')(function* (
  directory: string,
  names: Iterable<string>,
) {
  const path = yield* Path.Path;
  const observed = new Map<string, string | null | undefined>();

  for (const file of new Set(names)) {
    observed.set(file, yield* fingerprint(path.join(directory, file)));
  }

  return observed;
});

export const observe = Effect.fn('observe')(function* (
  directory: string,
  previous: Record<string, string> | undefined,
  bundle: Record<string, string>,
) {
  const kind = yield* inspect(directory);
  const readable = kind === 'Directory' && previous !== undefined;
  const names = readable ? [...Object.keys(previous), ...Object.keys(bundle)] : [];
  const observed = yield* fingerprints(directory, names);

  return { kind, observed };
});

export const discover = Effect.fn('discover')(function* (root: string) {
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

  if (names.length === 0) {
    return yield* fail('No skills in ' + directory + '. Run sakto from its checkout.');
  }

  return names;
});

export const readBundle = Effect.fn('readBundle')(function* (root: string, input: string) {
  const name = yield* Schema.decodeEffect(skillName)(input).pipe(
    Effect.mapError(() => fail('Invalid skill name: ' + input)),
  );

  const { bundle } = yield* bundleSkill(name, (source) => readSource(root, source)).pipe(
    Effect.mapError((error) => fail(name + ': ' + error.message)),
  );

  return bundle;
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
  ownership: ReadonlyMap<string, unknown>,
  report: string[],
) {
  const path = yield* Path.Path;
  const available = yield* discover(root);

  const installed = [...ownership.keys()];
  const added: string[] = [];

  for (const name of available.filter((skill) => !ownership.has(skill))) {
    if ((yield* inspect(path.join(destination, name))) === undefined) {
      added.push(name);
    } else {
      report.push('skipped ' + name + ': the folder holds another ' + name);
    }
  }

  return {
    removed: installed.filter((name) => !available.includes(name)),
    selection: [...installed.filter((name) => available.includes(name)), ...added],
  };
});

// Deepest folders first, so a skill folder empties before its own removal.
const folders = (directory: string, files: Iterable<string>) => {
  const found = new Set([directory]);

  for (const file of files) {
    const parts = file.split('/');

    for (parts.pop(); parts.length > 0; parts.pop()) {
      found.add(directory + '/' + parts.join('/'));
    }
  }

  return [...found].toSorted((left, right) => right.length - left.length);
};

export const removeSkill = Effect.fn('removeSkill')(function* (
  root: string,
  directory: string,
  previous: Record<string, string>,
) {
  const path = yield* Path.Path;
  const name = path.basename(directory);

  // A skill folder without its entry may be an incomplete checkout, not a dropped skill.
  if ((yield* inspect(path.join(root, 'skills', name))) !== undefined) {
    return yield* fail('skills/' + name + ' in this checkout has no SKILL.md');
  }

  const kind = yield* inspect(directory);
  const names = kind === 'Directory' ? Object.keys(previous) : [];
  const observed = yield* fingerprints(directory, names);

  const { conflicts, removals } = planRemoval(kind, previous, observed);

  return {
    conflicts: conflicts.map((file) => path.join(directory, file)),
    writes: removals.map(({ file, previous: hash }) => ({
      target: path.join(directory, file),
      previous: hash,
      text: undefined,
    })),
    emptied: conflicts.length > 0 ? [] : folders(directory, Object.keys(previous)),
  };
});

const prepare = Effect.fn('prepare')(function* (options: Options) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* files.realPath('.');
  const destination = yield* resolveDestination(options.destination);
  const manifest = path.resolve(destination, '.sakto.json');
  const { ownership, original } = yield* readManifest(manifest);
  const writes: Write[] = [];
  const removals: Write[] = [];
  const conflicts: string[] = [];
  const report: string[] = [];
  const reservations: string[] = [];
  const emptied: string[] = [];
  const { selection, removed } = yield* select(root, destination, ownership, report);

  for (const name of removed) {
    const removal = yield* removeSkill(
      root,
      path.resolve(destination, name),
      ownership.get(name) ?? {},
    );

    conflicts.push(...removal.conflicts);

    if (removal.conflicts.length === 0) {
      removals.push(...removal.writes);
      emptied.push(...removal.emptied);
      ownership.delete(name);
      report.push('remove ' + name);
    }
  }

  for (const name of new Set(selection)) {
    const bundle = yield* readBundle(root, name);
    const directory = path.resolve(destination, name);
    const previous = ownership.get(name);

    const { kind, observed } = yield* observe(directory, previous, bundle);
    const plan = planSkill(kind, previous, bundle, observed);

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
      'Installation conflicts. Resolve these paths:\n' +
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
    changed: writes.length > 0 || removed.length > 0,
    removals,
    destination,
    reservations,
    emptied,
  };
});

export const install = Effect.fn('install')(function* (options: Options) {
  const {
    writes,
    manifest,
    original,
    ownership,
    report,
    changed,
    destination,
    reservations,
    emptied,
    removals,
  } = yield* prepare(options);

  if (options.dryRun) {
    yield* Console.log('Dry run. No files written.');
  } else if (changed) {
    const text =
      JSON.stringify({ version: manifestVersion, skills: Object.fromEntries(ownership) }, null, 2) +
      '\n';

    const previous = original === undefined ? undefined : checksum(original);

    // Removals finish first, so a failure leaves only removals for a retry to resume.
    for (const write of removals) {
      yield* apply(write);
    }

    for (const directory of emptied) {
      yield* releaseChecked(directory);
    }

    const reserved = yield* reserve(destination, reservations);

    yield* Effect.forEach(writes, (write) => apply(write), { discard: true }).pipe(
      Effect.onError(() =>
        Effect.forEach(reserved, (directory) => Effect.ignore(releaseChecked(directory))),
      ),
    );

    yield* apply({ target: manifest, text, previous });
  }

  return yield* Console.log(report.join('\n'));
});
