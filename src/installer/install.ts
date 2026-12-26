import { Console, Effect, FileSystem, Path, Schema } from 'effect';

import { bundleSkill, readSource } from '../guidance.ts';
import { decodeManifest, isNewerManifest, manifestVersion, skillName } from './manifest.ts';
import type { OptionalSkill } from './plan.ts';
import { checksum, planRemoval, planSkill, withholdOptional } from './plan.ts';

interface Write {
  target: string;
  previous: string | undefined;
  text: string | undefined;
}

interface Addition {
  directory: string;
  bundle: Record<string, string>;
}

export interface Options {
  dryRun: boolean;
  with: OptionalSkill | undefined;
  without: OptionalSkill | undefined;
}

class InstallationError extends Schema.TaggedError<
  InstallationError,
  { readonly brand: unique symbol }
>()('InstallationError', {
  message: Schema.String,
}) {}

// One fixed name, so the next run can clear what a killed install left without touching other folders.
const stagingName = '.sakto-tmp';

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
  const input = new TextDecoder().decode(original);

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

const apply = Effect.fn('apply')(function* (staging: string, { target, previous, text }: Write) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const observed = yield* fingerprint(target);

  if (observed !== previous) {
    return yield* fail('Changed during installation: ' + target);
  }

  if (text === undefined) {
    return yield* files.remove(target);
  }

  const temporary = path.join(staging, '.file');

  yield* files.makeDirectory(path.dirname(target), { recursive: true });
  yield* files.writeFileString(temporary, text);

  // Unlike a rename, a link fails when something else has created the target since the check.
  if (previous === undefined) {
    yield* files.link(temporary, target);

    return yield* files.remove(temporary);
  }

  return yield* files.rename(temporary, target);
});

// Removes only a folder it finds empty, and leaves files and links alone.
export const release = Effect.fn('release')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const kind = yield* inspect(directory);

  if (kind === 'Directory' && (yield* files.readDirectory(directory)).length === 0) {
    yield* files.remove(directory);
  }
});

// The folder appears complete in one step, so a rerun recognizes it if the install stops here.
const add = Effect.fn('add')(function* (staging: string, { directory, bundle }: Addition) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const staged = path.join(staging, path.basename(directory));

  for (const [file, text] of Object.entries(bundle)) {
    const target = path.join(staged, file);

    yield* files.makeDirectory(path.dirname(target), { recursive: true });
    yield* files.writeFileString(target, text);
  }

  if ((yield* inspect(directory)) !== undefined) {
    return yield* fail('Changed during installation: ' + directory);
  }

  return yield* files.rename(staged, directory);
});

export const observe = Effect.fn('observe')(function* (
  directory: string,
  previous: Record<string, string> | undefined,
  bundle: Record<string, string>,
  requested: boolean,
) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const kind = yield* inspect(directory);
  const observed = new Map<string, string | null | undefined>();

  if (kind === 'Directory' && previous === undefined) {
    const entries = yield* files
      .readDirectory(directory, { recursive: true })
      .pipe(Effect.orElseSucceed(() => ['']));

    // An update can leave an empty folder behind, so only files make the folder someone else's.
    for (const entry of entries) {
      const type = yield* inspect(path.join(directory, entry)).pipe(
        Effect.orElseSucceed(() => null),
      );

      if (entry === '' || type !== 'Directory') {
        observed.set(entry, null);
      }
    }
  }

  if (kind === 'Directory') {
    for (const file of new Set([...Object.keys(previous ?? {}), ...Object.keys(bundle)])) {
      const actual = fingerprint(path.join(directory, file));

      // An unreadable or linked path in a folder sakto does not own only means the skill is foreign.
      observed.set(
        file,
        yield* previous === undefined ? Effect.orElseSucceed(actual, () => null) : actual,
      );
    }
  }

  const plan = planSkill(kind, previous, bundle, observed);
  const chosen = requested || previous !== undefined;

  return chosen ? plan : withholdOptional(path.basename(directory), plan);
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
  requested: boolean,
) {
  const path = yield* Path.Path;
  const name = path.basename(directory);

  // A skill folder without its entry may be an incomplete checkout, not a dropped skill.
  if (!requested && (yield* inspect(path.join(root, 'skills', name))) !== undefined) {
    return yield* fail('skills/' + name + ' in this checkout has no SKILL.md');
  }

  const kind = yield* inspect(directory);
  const observed = new Map<string, string | null | undefined>();

  if (kind === 'Directory') {
    for (const file of Object.keys(previous)) {
      observed.set(file, yield* fingerprint(path.join(directory, file)));
    }
  }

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

const skipReport = (name: string, action: 'foreign' | 'optional'): string =>
  action === 'optional'
    ? 'optional ' + name + ': add it with --with ' + name
    : 'skipped ' + name + ': the folder holds another ' + name;

const prepare = Effect.fn('prepare')(function* (folder: string, options: Options) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* files.realPath('.');
  const destination = yield* resolveDestination(folder);
  const manifest = path.resolve(destination, '.sakto.json');
  const { ownership, original } = yield* readManifest(manifest);
  const writes: Write[] = [];
  const removals: Write[] = [];
  const conflicts: string[] = [];
  const report: string[] = [];
  const additions: Addition[] = [];
  const emptied: string[] = [];
  const available = yield* discover(root);

  const removed = [...ownership.keys()].filter(
    (name) => name === options.without || !available.includes(name),
  );

  let changed = removed.length > 0;

  for (const name of removed) {
    const removal = yield* removeSkill(
      root,
      path.resolve(destination, name),
      ownership.get(name) ?? {},
      name === options.without,
    );

    conflicts.push(...removal.conflicts);

    if (removal.conflicts.length === 0) {
      removals.push(...removal.writes);
      emptied.push(...removal.emptied);
      ownership.delete(name);
      report.push('remove ' + name);
    }
  }

  for (const name of available.filter((skill) => skill !== options.without)) {
    const bundle = yield* readBundle(root, name);
    const directory = path.resolve(destination, name);
    const previous = ownership.get(name);

    const plan = yield* observe(directory, previous, bundle, name === options.with);

    if (plan.action === 'conflict') {
      for (const file of plan.paths) {
        conflicts.push(path.join(directory, file));
      }

      continue;
    }

    if (!('desired' in plan)) {
      report.push(skipReport(name, plan.action));

      continue;
    }

    ownership.set(name, plan.desired);
    changed ||= plan.action !== 'unchanged';
    report.push(plan.action + ' ' + name);

    if (plan.action === 'add') {
      additions.push({ directory, bundle });
    }

    if (plan.action === 'update') {
      writes.push(
        ...plan.writes.map(({ file, previous: hash, text }) => ({
          target: path.join(directory, file),
          previous: hash,
          text,
        })),
      );
    }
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
    changed,
    staging: path.join(destination, stagingName),
    removals,
    additions,
    emptied,
  };
});

type Prepared = Effect.Success<ReturnType<typeof prepare>>;

const write = Effect.fn('write')(function* (prepared: Prepared) {
  const { staging, manifest, original, ownership } = prepared;
  const files = yield* FileSystem.FileSystem;

  const text =
    JSON.stringify({ version: manifestVersion, skills: Object.fromEntries(ownership) }, null, 2) +
    '\n';

  const previous = original === undefined ? undefined : checksum(original);

  yield* files.makeDirectory(staging, { recursive: true });

  // Removals finish first, so a failure leaves only removals for a retry to resume.
  for (const removal of prepared.removals) {
    yield* apply(staging, removal);
  }

  for (const directory of prepared.emptied) {
    yield* release(directory);
  }

  for (const addition of prepared.additions) {
    yield* add(staging, addition);
  }

  for (const update of prepared.writes) {
    yield* apply(staging, update);
  }

  yield* apply(staging, { target: manifest, text, previous });
});

export const install = Effect.fn('install')(function* (folder: string, options: Options) {
  const files = yield* FileSystem.FileSystem;
  const prepared = yield* prepare(folder, options);
  const clear = files.remove(prepared.staging, { recursive: true, force: true });

  if (options.dryRun) {
    yield* Console.log('Dry run. No files written.');
  } else {
    yield* clear;

    if (prepared.changed) {
      yield* write(prepared).pipe(Effect.ensuring(Effect.ignore(clear)));
    }
  }

  return yield* Console.log(prepared.report.join('\n'));
});
