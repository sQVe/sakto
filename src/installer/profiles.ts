import { Effect, FileSystem, Path, Schema } from 'effect';

class NoProfiles extends Schema.TaggedError<NoProfiles, { readonly brand: unique symbol }>()(
  'NoProfiles',
  { message: Schema.String },
) {}

// Other tools also use names such as `~/.claude-notes`. The harness creates these files on first use.
const markers: Record<string, readonly string[]> = {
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

  return rows.map((row) => row.split(' '));
});

// A path that exists but cannot be read counts as present, so the check reports it.
const present = Effect.fn('present')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;

  return yield* files.lstat(target).pipe(
    Effect.as(true),
    Effect.catchReason('PlatformError', 'NotFound', () => Effect.succeed(false)),
    Effect.orElseSucceed(() => true),
  );
});

const isFile = Effect.fn('isFile')(function* (target: string) {
  const files = yield* FileSystem.FileSystem;

  return yield* files.stat(target).pipe(
    Effect.map((info) => info.type !== 'Directory'),
    Effect.orElseSucceed(() => false),
  );
});

const isProfile = Effect.fn('isProfile')(function* (harness: string, directory: string) {
  const path = yield* Path.Path;

  const marked = yield* Effect.forEach(markers[harness] ?? [], (marker) =>
    present(path.join(directory, marker)),
  );

  return marked.includes(true);
});

const listTargets = Effect.fn('listTargets')(function* (home: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = (yield* files.readDirectory(home)).toSorted();
  const targets: { harness: string; skills: string }[] = [];

  for (const [harness = '', pattern = ''] of yield* readPatterns()) {
    const [top = '', ...rest] = pattern.split('/');

    for (const name of names.filter((entry) => matches(top, entry))) {
      if (!(yield* isFile(path.join(home, name)))) {
        targets.push({ harness, skills: path.join(home, name, ...rest) });
      }
    }
  }

  return targets;
});

// The installer rejects a destination reached through a link, also one it would create.
export const resolveFolder = Effect.fn('resolveFolder')(function* (folder: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = files.realPath(path.dirname(folder));

  return yield* files.realPath(folder).pipe(
    Effect.catch(() => parent.pipe(Effect.map((real) => path.join(real, path.basename(folder))))),
    Effect.orElseSucceed(() => folder),
  );
});

// Maps each skill folder to the profiles that read it from elsewhere.
export const findSkillFolders = Effect.fn('findSkillFolders')(function* (home: string) {
  const path = yield* Path.Path;
  const shared = path.join(home, '.agents/skills');
  const folders = new Map<string, string[]>();

  for (const { harness, skills } of yield* listTargets(home)) {
    const directory = path.dirname(skills);
    const installed = yield* present(path.join(skills, '.sakto.json'));

    if (installed) {
      folders.set(skills, []);
    } else if (yield* isProfile(harness, directory)) {
      const readsShared = harness === 'codex';
      const folder = readsShared ? shared : skills;
      const users = readsShared ? [directory] : [];

      folders.set(folder, [...(folders.get(folder) ?? []), ...users]);
    }
  }

  if (folders.size === 0) {
    return yield* new NoProfiles({
      message:
        'No agent profiles in ' +
        home +
        '. Start your agent once, or install with -d <folder>, the folder it reads skills from.',
    });
  }

  return folders;
});
