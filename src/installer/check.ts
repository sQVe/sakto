import { Config, Console, Effect, FileSystem, Path, Result, Schema } from 'effect';
import type { PlatformError } from 'effect';

import {
  checkBuiltins,
  findLinkedFolders,
  isEntryHiding,
  isExcluded,
  readAntigravity,
} from './antigravitySettings.ts';
import { checkClaude } from './claudeSettings.ts';
import { checkCodex } from './codexSettings.ts';
import { fails, hiddenSkills, quote, unverified } from './finding.ts';
import type { Finding } from './finding.ts';
import { discover, observe, readBundle, readManifest, removeSkill } from './install.ts';
import { assessSkill } from './plan.ts';
import type { SkillState } from './plan.ts';
import { findProfiles, findT3Profiles, t3Root } from './profiles.ts';
import type { Profile } from './profiles.ts';
import { resolvePath } from './settingsFile.ts';

type Heading = Pick<Profile, 'harness' | 'directory'>;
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
  t3: 'Antigravity in T3 Code',
};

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

const checkFolder = Effect.fn('checkFolder')(function* (
  root: string,
  bundles: Bundles,
  folder: string,
) {
  return yield* checkSkills(root, bundles, folder).pipe(
    Effect.catch((error) => Effect.succeed([unverified(error.message)])),
  );
});

const checkInstallation = Effect.fn('checkInstallation')(function* (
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

  return yield* checkFolder(root, bundles, folder);
});

const settled = (findings: readonly Finding[]): readonly Finding[] =>
  findings.length === 0 ? [{ level: 'ok', message: 'settings need no change' }] : findings;

const checkT3 = Effect.fn('checkT3')(function* (
  home: string,
  root: string,
  bundles: Bundles,
  profile: Profile,
  profiles: readonly Profile[],
) {
  const path = yield* Path.Path;
  const file = path.join(profile.directory, 'skills.json');
  const { entries = [], exclude = [] } = yield* readAntigravity(file);
  const linked = yield* findLinkedFolders(home, profile.skills, entries);
  const builtins = path.join(profile.directory, '../antigravity-acp/builtin/skills');
  const competing = yield* checkBuiltins(file, builtins, exclude);
  const [first] = linked;

  if (first === undefined) {
    const target = path.join(home, '.gemini/config/skills');
    const exists = profiles.some(({ skills, installed }) => skills === target && installed);
    const install = exists ? '' : 'run pnpm sakto install -d ' + quote(target) + ', then ';
    const fix = install + 'add {"path": "' + target + '"} to "entries" in ' + file;

    return [{ level: 'problem', message: 'not installed', fix } satisfies Finding, ...competing];
  }

  const hidden = [...bundles.keys()].filter((name) =>
    linked.every(
      ({ folder, entry }) => isExcluded(exclude, folder, name) || isEntryHiding(entry, name),
    ),
  );

  const settings = [
    ...hiddenSkills(hidden, 'change "exclude" and "include_only" in ' + file),
    ...competing,
  ];

  const known = profiles.filter(({ installed }) => installed);
  const folders = yield* Effect.forEach(known, ({ skills }) => resolvePath(home, skills));

  if (folders.includes(first.folder)) {
    const message = 'uses the skills in ' + first.folder.replace(home, '~');

    return [{ level: 'ok', message } satisfies Finding, ...settled(settings)];
  }

  return [...(yield* checkFolder(root, bundles, first.folder)), ...settled(settings)];
});

const checkSettings = Effect.fn('checkSettings')(function* (
  home: string,
  profile: Profile,
  shared: Profile | undefined,
  skills: readonly string[],
) {
  const path = yield* Path.Path;
  const { harness, directory } = profile;

  if (harness === 'claude') {
    return yield* checkClaude(directory, skills);
  }

  if (harness === 'codex') {
    const folders = shared === undefined ? [profile.skills] : [profile.skills, shared.skills];

    return yield* checkCodex(home, directory, folders, skills);
  }

  const file = path.join(directory, 'skills.json');
  const { exclude = [] } = yield* readAntigravity(file);

  const builtins = path.join(directory, '../antigravity-cli/builtin/skills');
  const hidden = skills.filter((name) => isExcluded(exclude, profile.skills, name));
  const removal = 'remove them from "exclude" in ' + file;

  return [...hiddenSkills(hidden, removal), ...(yield* checkBuiltins(file, builtins, exclude))];
});

const settingsFiles = {
  claude: 'settings.json',
  codex: 'config.toml',
  antigravity: 'skills.json',
  t3: 'skills.json',
};

// A parser's message can quote the file, which may hold secrets.
const describeFailure = (error: Error): string =>
  error.name === 'PlatformError' ? error.message : 'sakto does not recognize its format';

const checkProfile = Effect.fn('checkProfile')(function* (
  home: string,
  root: string,
  bundles: Bundles,
  profile: Profile,
  profiles: readonly Profile[],
) {
  const { harness, directory } = profile;
  const shared = profiles.find((other) => other.harness === 'shared');

  if (harness === 'shared') {
    return yield* checkInstallation(root, bundles, profile, shared);
  }

  const failed = (error: Error) =>
    Effect.succeed([
      unverified(directory + '/' + settingsFiles[harness] + ': ' + describeFailure(error)),
    ]);

  if (harness === 't3') {
    return yield* checkT3(home, root, bundles, profile, profiles).pipe(Effect.catch(failed));
  }

  const installation = yield* checkInstallation(root, bundles, profile, shared);

  const settings = yield* checkSettings(home, profile, shared, [...bundles.keys()]).pipe(
    Effect.map(settled),
    Effect.catch(failed),
  );

  return [...installation, ...settings];
});

const render = (
  home: string,
  { harness, directory }: Heading,
  findings: readonly Finding[],
): string => {
  const lines = [directory.replace(home, '~') + ' (' + harnessNames[harness] + ')'];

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
  const path = yield* Path.Path;
  const listed = yield* findProfiles(home);
  const t3 = yield* Effect.result(findT3Profiles(home));
  const profiles = Result.isSuccess(t3) ? [...listed, ...t3.success] : listed;
  const results: { heading: Heading; found: readonly Finding[] }[] = [];

  for (const profile of profiles) {
    const found = yield* checkProfile(home, root, bundles, profile, profiles);

    results.push({ heading: profile, found });
  }

  if (Result.isFailure(t3)) {
    const heading: Heading = { harness: 't3', directory: path.join(home, t3Root) };

    results.push({ heading, found: [unverified(t3.failure.message)] });
  }

  if (results.length === 0) {
    return yield* new CheckFailed({ message: 'No agent profiles in ' + home });
  }

  const sections = results.map(({ heading, found }) => render(home, heading, found));
  const findings = results.flatMap(({ found }) => found);

  yield* Console.log(sections.join('\n\n'));

  if (findings.some(fails)) {
    return yield* new CheckFailed({ message: summarize(findings) });
  }

  return undefined;
});
