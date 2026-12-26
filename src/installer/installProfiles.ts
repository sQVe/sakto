import { Config, Console, Effect, FileSystem, Schema } from 'effect';

import type { Options } from './install.ts';
import { install } from './install.ts';
import { findSkillFolders, resolveFolder } from './profiles.ts';

class ProfilesFailed extends Schema.TaggedError<
  ProfilesFailed,
  { readonly brand: unique symbol }
>()('ProfilesFailed', { message: Schema.String }) {}

export const installProfiles = Effect.fn('installProfiles')(function* (options: Options) {
  const files = yield* FileSystem.FileSystem;
  const home = yield* files.realPath(yield* Config.String('HOME'));
  const found = yield* findSkillFolders(home);
  const folders = new Set(yield* Effect.forEach(found.keys(), resolveFolder));

  const installed = yield* Effect.forEach(folders, (folder) =>
    Console.log(folder.replace(home + '/', '~/')).pipe(
      Effect.andThen(install(folder, options)),
      Effect.as(true),
      Effect.catch((error) => Console.log(error.message).pipe(Effect.as(false))),
    ),
  );

  if (installed.includes(false)) {
    return yield* new ProfilesFailed({
      message: 'Some folders were not installed. See the messages above.',
    });
  }

  return undefined;
});
