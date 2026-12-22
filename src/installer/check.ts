import { Config, Console, Effect, FileSystem, Path, Schema } from 'effect';
import type { PlatformError } from 'effect';

import { discover, observe, readBundle, readManifest, removeSkill } from './install.ts';
import { assessSkill } from './plan.ts';
import type { SkillState } from './plan.ts';
import { findProfiles } from './profiles.ts';
import type { Profile } from './profiles.ts';

interface Finding {
  level: 'ok' | 'problem' | 'could not verify';
  message: string;
  fix?: string;
}

type Bundles = ReadonlyMap<string, Record<string, string>>;

class CheckFailed extends Schema.TaggedError<CheckFailed, { readonly brand: unique symbol }>()(
  'CheckFailed',
  { message: Schema.String },
) {}

const harnessNames: Record<Profile['harness'], string> = {
  shared: 'shared',
  claude: 'Claude Code',
  codex: 'Codex',
  antigravity: 'Antigravity',
};

const quote = (value: string): string =>
  /^[\w./@-]+$/u.test(value) ? value : "'" + value.replaceAll("'", "'\\''") + "'";

const unverified = (message: string): Finding => ({ level: 'could not verify', message });

const readCheckout = Effect.fn('readCheckout')(function* () {
  const files = yield* FileSystem.FileSystem;
  const root = yield* files.realPath('.');
  const bundles = new Map<string, Record<string, string>>();

  for (const name of (yield* discover(root)).toSorted()) {
    bundles.set(name, yield* readBundle(root, name));
  }

  return { root, bundles };
});

const readState = Effect.fn('readState')(function* (
  root: string,
  directory: string,
  previous: Record<string, string> | undefined,
  bundle: Record<string, string> | undefined,
): Effect.fn.Return<
  SkillState,
  Effect.Error<ReturnType<typeof removeSkill>>,
  FileSystem.FileSystem | Path.Path
> {
  if (bundle === undefined) {
    const path = yield* Path.Path;
    const { conflicts } = yield* removeSkill(root, directory, previous ?? {});

    const edits = conflicts.map((conflict) => {
      const file = path.relative(directory, conflict);

      return file === '' ? 'replaced folder' : 'edited ' + file;
    });

    return edits.length === 0
      ? { state: 'dropped' }
      : { state: 'changed', changes: edits, checkout: 'dropped' };
  }

  const { kind, observed } = yield* observe(directory, previous, bundle);

  return assessSkill(kind, previous, bundle, observed);
});

const changedLabels = {
  current: 'changed',
  outdated: 'changed, and different in this checkout',
  dropped: 'changed and no longer in this checkout',
};

const describeManual = (skills: string, name: string, found: SkillState): Finding[] => {
  const move = 'move ' + quote(skills + '/' + name) + ' away';

  if (found.state === 'blocked') {
    const message = 'blocked: ' + name + ' (another skill uses the folder)';

    return [{ level: 'problem', message, fix: move }];
  }

  if (found.state !== 'changed') {
    return [];
  }

  const label = changedLabels[found.checkout] + ': ' + name;
  const entry = 'delete the "' + name + '" entry in ' + quote(skills + '/.sakto.json');
  const gone = found.changes.includes('missing folder');

  return [
    {
      level: 'problem',
      message: label + ' (' + found.changes.join(', ') + ')',
      fix: gone ? entry : move + ' and ' + entry,
    },
  ];
};

const installedByRun = [
  ['missing', 'missing'],
  ['outdated', 'different in this checkout'],
  ['dropped', 'no longer in this checkout'],
] as const;

// One changed or unreadable skill stops the whole install, so the command comes after every manual fix.
const describeSkills = (
  skills: string,
  states: ReadonlyMap<string, SkillState>,
  unreadable: readonly Finding[],
): Finding[] => {
  const install = 'pnpm sakto install -d ' + quote(skills);
  const manual = [...states].flatMap(([name, found]) => describeManual(skills, name, found));
  const first = [...unreadable, ...manual];
  const fix = first.length > 0 ? 'resolve the lines above, then run ' + install : install;
  const groups: Finding[] = [];

  for (const [state, label] of installedByRun) {
    const names = [...states].filter(([, found]) => found.state === state).map(([name]) => name);
    const absent = state === 'missing' && names.length === states.size;
    const message = absent ? 'not installed' : label + ': ' + names.join(', ');

    if (names.length > 0) {
      groups.push({ level: 'problem', message, fix });
    }
  }

  const last = manual.at(-1);

  if (groups.length === 0 && last !== undefined) {
    last.fix += ', then run ' + install;
  }

  return [...first, ...groups];
};

// The installer rejects a destination reached through a link, also one it would create.
const resolveFolder = (
  target: string,
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const resolveParent = Effect.suspend(() => resolveFolder(path.dirname(target))).pipe(
      Effect.map((parent) => path.join(parent, path.basename(target))),
    );

    return yield* files
      .realPath(target)
      .pipe(Effect.catchReason('PlatformError', 'NotFound', () => resolveParent));
  });

const checkSkills = Effect.fn('checkSkills')(function* (
  root: string,
  bundles: Bundles,
  folder: string,
) {
  const path = yield* Path.Path;
  const skills = yield* resolveFolder(folder);
  const { ownership } = yield* readManifest(path.join(skills, '.sakto.json'));
  const states = new Map<string, SkillState>();
  const unreadable: Finding[] = [];

  for (const name of new Set([...bundles.keys(), ...ownership.keys()])) {
    yield* readState(root, path.join(skills, name), ownership.get(name), bundles.get(name)).pipe(
      Effect.match({
        onSuccess: (state) => states.set(name, state),
        onFailure: (error) => unreadable.push(unverified(name + ': ' + error.message)),
      }),
    );
  }

  const findings = describeSkills(skills, states, unreadable);
  const matching = String(bundles.size) + ' skills match this checkout';
  const ok: Finding = { level: 'ok', message: matching };

  return findings.length === 0 ? [ok] : findings;
});

const checkProfile = Effect.fn('checkProfile')(function* (
  root: string,
  bundles: Bundles,
  profile: Profile,
  shared: Profile | undefined,
) {
  const path = yield* Path.Path;
  const readsShared = profile.harness === 'codex' && !profile.installed;

  if (readsShared && shared !== undefined) {
    return [{ level: 'ok', message: 'uses the skills in ~/.agents/skills' } satisfies Finding];
  }

  const folder = readsShared
    ? path.resolve(profile.directory, '../.agents/skills')
    : profile.skills;

  return yield* checkSkills(root, bundles, folder).pipe(
    Effect.catch((error) => Effect.succeed([unverified(error.message)])),
  );
});

const render = (home: string, profile: Profile, findings: readonly Finding[]): string => {
  const directory = profile.directory.replace(home, '~');
  const lines = [directory + ' (' + harnessNames[profile.harness] + ')'];

  for (const { level, message, fix } of findings) {
    lines.push('  ' + level + ': ' + message);

    if (fix !== undefined) {
      lines.push('    fix: ' + fix);
    }
  }

  return lines.join('\n');
};

const summarize = (findings: readonly Finding[]): string => {
  const count = (level: Finding['level']) =>
    findings.filter((finding) => finding.level === level).length;

  const problems = count('problem');
  const label = problems === 1 ? ' problem, ' : ' problems, ';

  return problems + label + count('could not verify') + ' could not be verified';
};

export const check = Effect.fn('check')(function* () {
  const files = yield* FileSystem.FileSystem;
  const home = yield* files.realPath(yield* Config.String('HOME'));
  const { root, bundles } = yield* readCheckout();
  const profiles = yield* findProfiles(home);

  if (profiles.length === 0) {
    return yield* new CheckFailed({ message: 'No agent profiles in ' + home });
  }

  const shared = profiles.find((profile) => profile.harness === 'shared');
  const findings: Finding[] = [];
  const sections: string[] = [];

  for (const profile of profiles) {
    const found: Finding[] = yield* checkProfile(root, bundles, profile, shared);

    findings.push(...found);
    sections.push(render(home, profile, found));
  }

  yield* Console.log(sections.join('\n\n'));

  if (findings.some((finding) => finding.level !== 'ok')) {
    return yield* new CheckFailed({ message: summarize(findings) });
  }

  return undefined;
});
