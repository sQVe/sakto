import { Effect, FileSystem, Path, Schema } from 'effect';

import { isDirectory, listSubfolders } from './settingsFile.ts';

export interface Profile {
  harness: Harness;
  directory: string;
  skills: string;
  installed: boolean;
}

const listedSchema = Schema.Literals(['shared', 'claude', 'codex', 'antigravity']);

type Harness = typeof listedSchema.Type | 't3';

// Other tools also use names such as `~/.claude-notes`. The harness creates these files on first use.
const markers: Record<typeof listedSchema.Type, readonly string[]> = {
  shared: [],
  claude: ['projects'],
  codex: ['config.toml', 'installation_id'],
  antigravity: ['.'],
};

const matches = (pattern: string, name: string): boolean =>
  pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;

const readPatterns = Effect.fn('readPatterns')(function* () {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const list = yield* path.fromFileUrl(new URL('skillFolders.txt', import.meta.url));
  const text = yield* files.readFileString(list);
  const rows = text.trim().split('\n');

  return yield* Effect.forEach(rows, (row) => {
    const [harness, pattern = ''] = row.split(' ');

    return Schema.decodeUnknownEffect(listedSchema)(harness).pipe(
      Effect.map((known) => ({ harness: known, pattern })),
      Effect.orDie,
    );
  });
});

export const t3Root = '.t3/userdata/providers/antigravity';

// T3 Code runs Antigravity from profiles of its own.
export const findT3Profiles = Effect.fn('findT3Profiles')(function* (home: string) {
  const path = yield* Path.Path;
  const root = path.join(home, t3Root);
  const names = yield* listSubfolders(root);

  return names.map((name): Profile => {
    const directory = path.join(root, name, 'config');

    return { harness: 't3', directory, skills: path.join(directory, 'skills'), installed: false };
  });
});

export const findProfiles = Effect.fn('findProfiles')(function* (home: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = (yield* files.readDirectory(home)).toSorted();
  const profiles: Profile[] = [];

  // An unreadable folder counts as present, so the check reports it instead of leaving it out.
  const present = (target: string) => files.exists(target).pipe(Effect.orElseSucceed(() => true));

  for (const { harness, pattern } of yield* readPatterns()) {
    const [top = '', ...rest] = pattern.split('/');

    for (const name of names.filter((entry) => matches(top, entry))) {
      if (!(yield* isDirectory(path.join(home, name)))) {
        continue;
      }

      const skills = path.join(home, name, ...rest);
      const directory = path.dirname(skills);
      const installed = yield* present(path.join(skills, '.sakto.json'));

      const used = yield* Effect.forEach(markers[harness], (marker) =>
        present(path.join(directory, marker)),
      );

      if (installed || used.includes(true)) {
        profiles.push({ harness, directory, skills, installed });
      }
    }
  }

  return profiles;
});
