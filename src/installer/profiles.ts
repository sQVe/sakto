import { Effect, FileSystem, Path, Schema } from 'effect';

export interface Profile {
  harness: Harness;
  directory: string;
  skills: string;
  installed: boolean;
}

const harnessSchema = Schema.Literals(['shared', 'claude', 'codex', 'antigravity']);

type Harness = typeof harnessSchema.Type;

// Other tools also use names such as `~/.claude-notes`. The harness creates these files on first use.
const markers: Record<Harness, readonly string[]> = {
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

    return Schema.decodeUnknownEffect(harnessSchema)(harness).pipe(
      Effect.map((known) => ({ harness: known, pattern })),
      Effect.orDie,
    );
  });
});

export const findProfiles = Effect.fn('findProfiles')(function* (home: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = (yield* files.readDirectory(home)).toSorted();
  const profiles: Profile[] = [];

  // An unreadable folder counts as present, so the check reports it instead of leaving it out.
  const present = (target: string) => files.exists(target).pipe(Effect.orElseSucceed(() => true));

  const isDirectory = (target: string) =>
    files.stat(target).pipe(
      Effect.map((info) => info.type === 'Directory'),
      Effect.orElseSucceed(() => false),
    );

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
