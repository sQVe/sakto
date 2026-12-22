import { Effect, FileSystem, Path } from 'effect';

// A missing file means the harness runs on its defaults.
export const readSettings = Effect.fn('readSettings')(function* (file: string) {
  const files = yield* FileSystem.FileSystem;

  return yield* files
    .readFileString(file)
    .pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.undefined));
});

export const listFolder = Effect.fn('listFolder')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;

  return yield* files
    .readDirectory(directory)
    .pipe(Effect.catchReason('PlatformError', 'NotFound', () => Effect.undefined));
});

export const isDirectory = Effect.fn('isDirectory')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;

  return yield* files.stat(target).pipe(
    Effect.map((info) => info.type === 'Directory'),
    Effect.orElseSucceed(() => false),
  );
});

export const listSubfolders = Effect.fn('listSubfolders')(function* (directory: string) {
  const path = yield* Path.Path;
  const names = (yield* listFolder(directory)) ?? [];

  return (yield* Effect.filter(names, (name) =>
    isDirectory(path.join(directory, name)),
  )).toSorted();
});

// Harnesses accept `~/` and linked paths, so compare the real ones.
export const resolvePath = Effect.fn('resolvePath')(function* (home: string, target: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = target.startsWith('~/') ? path.join(home, target.slice(2)) : target;

  return yield* files.realPath(absolute).pipe(Effect.orElseSucceed(() => absolute));
});
