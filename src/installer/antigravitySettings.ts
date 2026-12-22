import { Effect, FileSystem, Path, Schema } from 'effect';

import type { Finding } from './finding.ts';
import { listFolder, readSettings, resolvePath } from './settingsFile.ts';

const patterns = Schema.optionalKey(Schema.Array(Schema.String));

const entrySchema = Schema.Struct({
  path: Schema.String,
  include_only: patterns,
  exclude: patterns,
});

const settingsSchema = Schema.Struct({
  entries: Schema.optionalKey(Schema.Array(entrySchema)),
  exclude: patterns,
});

type Entry = typeof entrySchema.Type;

const decode = Schema.decodeEffect(Schema.fromJsonString(settingsSchema));

export const readAntigravity = Effect.fn('readAntigravity')(function* (file: string) {
  const text = yield* readSettings(file);

  return yield* decode(text ?? '{}');
});

// Antigravity matches a pattern with a slash against the end of the path, and any other as a name.
export const isExcluded = (exclude: readonly string[], folder: string, name: string): boolean =>
  exclude.some((pattern) =>
    pattern.includes('/') ? (folder + '/' + name).endsWith(pattern) : pattern === name,
  );

export const checkBuiltins = Effect.fn('checkBuiltins')(function* (
  file: string,
  builtins: string,
  exclude: readonly string[],
) {
  const folders = yield* listFolder(builtins);
  const findings: Finding[] = [];

  if (folders === undefined) {
    findings.push({ level: 'warning', message: 'could not list built-in skills in ' + builtins });

    return findings;
  }

  const competing = folders.filter((name) => !isExcluded(exclude, builtins, name)).toSorted();

  if (competing.length > 0) {
    findings.push({
      level: 'warning',
      message: 'built-in skills may be on: ' + competing.join(', '),
      fix: 'add "/builtin/skills/<name>" for each to the top-level "exclude" in ' + file,
    });
  }

  return findings;
});

export const isEntryHiding = (
  { path, include_only: only, exclude = [] }: Entry,
  name: string,
): boolean => {
  const omitted = only !== undefined && !only.includes(name);

  return omitted || isExcluded(exclude, path.replace(/\/+$/u, ''), name);
};

// T3 Code's own profile links its skill folder or lists others in `entries`.
export const findLinkedFolders = Effect.fn('findLinkedFolders')(function* (
  home: string,
  skills: string,
  entries: readonly Entry[],
) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const linked: { folder: string; entry: Entry }[] = [];

  for (const entry of [{ path: skills }, ...entries]) {
    const folder = yield* resolvePath(home, entry.path);

    if (yield* files.exists(path.join(folder, '.sakto.json'))) {
      linked.push({ folder, entry });
    }
  }

  return linked;
});
