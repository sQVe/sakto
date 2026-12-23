import { Config, Console, Effect, FileSystem, Path, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { discover, observe, readBundle, readManifest, removeSkill } from './install.ts';
import { findSkillFolders } from './profiles.ts';

type Bundles = ReadonlyMap<string, Record<string, string>>;

class CheckFailed extends Schema.TaggedError<CheckFailed, { readonly brand: unique symbol }>()(
  'CheckFailed',
  { message: Schema.String },
) {}

const quote = (value: string): string =>
  /^[\w./@-]+$/u.test(value) ? value : "'" + value.replaceAll("'", "'\\''") + "'";

const readCheckout = Effect.fn('readCheckout')(function* () {
  const files = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* files.realPath('.');
  const bundles = new Map<string, Record<string, string>>();

  const sparse = yield* spawner
    .string(ChildProcess.make('git', ['config', '--bool', 'core.sparseCheckout'], { cwd: root }))
    .pipe(Effect.orElseSucceed(() => ''));

  // Skills outside a sparse checkout would look dropped, and the suggested install removes those.
  if (sparse.trim() === 'true') {
    return yield* new CheckFailed({
      message: 'Run sakto check from a checkout that is not sparse.',
    });
  }

  for (const name of (yield* discover(root)).toSorted()) {
    bundles.set(name, yield* readBundle(root, name));
  }

  return { root, bundles };
});

// The installer rejects a destination reached through a link, also one it would create.
const resolveFolder = Effect.fn('resolveFolder')(function* (folder: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = files.realPath(path.dirname(folder));

  return yield* files.realPath(folder).pipe(
    Effect.catch(() => parent.pipe(Effect.map((real) => path.join(real, path.basename(folder))))),
    Effect.orElseSucceed(() => folder),
  );
});

// Returns lines for what `install` refuses, a note for what it skips and a group for what it repairs.
const checkSkill = Effect.fn('checkSkill')(function* (
  root: string,
  directory: string,
  previous: Record<string, string> | undefined,
  bundle: Record<string, string> | undefined,
) {
  const path = yield* Path.Path;
  const name = path.basename(directory);

  if (bundle === undefined) {
    const { conflicts } = yield* removeSkill(root, directory, previous ?? {});

    return conflicts.length === 0
      ? { group: 'no longer in this checkout' }
      : {
          lines: [
            'problem: changed and no longer in this checkout: ' + name,
            '  fix: move away ' + conflicts.map(quote).join(', '),
          ],
        };
  }

  const plan = yield* observe(directory, previous, bundle);

  if (plan.action === 'foreign') {
    return { note: 'skipped: ' + name + ' (the folder holds another ' + name + ')' };
  }

  if (plan.action !== 'conflict') {
    if (plan.action !== 'unchanged' && plan.writes.length === 0) {
      return { group: 'installed but not recorded' };
    }

    const groups = { add: 'missing', update: 'different in this checkout', unchanged: undefined };

    return { group: groups[plan.action] };
  }

  const manifest = quote(path.join(path.dirname(directory), '.sakto.json'));
  const changed = plan.paths.map((file) => file || 'the whole folder').join(', ');

  return {
    lines: [
      'problem: changed: ' + name + ' (' + changed + ')',
      '  fix: move ' + quote(directory) + ' away and delete its entry in ' + manifest,
      '  after the install, put back your own files that sakto does not have',
    ],
  };
});

const checkFolder = Effect.fn('checkFolder')(function* (
  root: string,
  bundles: Bundles,
  folder: string,
) {
  const path = yield* Path.Path;
  const skills = yield* resolveFolder(folder);
  const { ownership } = yield* readManifest(path.join(skills, '.sakto.json'));
  const lines: string[] = [];
  const notes: string[] = [];
  const groups = new Map<string, string[]>();

  for (const name of new Set([...bundles.keys(), ...ownership.keys()])) {
    const directory = path.join(skills, name);

    const found = yield* checkSkill(root, directory, ownership.get(name), bundles.get(name)).pipe(
      Effect.catch((error) =>
        Effect.succeed({ lines: ['could not verify: ' + name + ': ' + error.message] }),
      ),
    );

    if ('lines' in found) {
      lines.push(...found.lines);
    } else if ('note' in found) {
      notes.push(found.note);
    } else if (found.group !== undefined) {
      groups.set(found.group, [...(groups.get(found.group) ?? []), name]);
    }
  }

  // One skill the installer refuses stops the whole install.
  const start = lines.length > 0 ? 'after resolving the lines above, run' : 'fix: run';

  for (const [group, names] of groups) {
    lines.push('problem: ' + group + ': ' + names.join(', '));
  }

  if (lines.length > 0) {
    lines.push(start + ' from an up-to-date main: pnpm sakto install -d ' + quote(skills));

    return { failed: true, lines: [...lines, ...notes] };
  }

  const matching = String(bundles.size - notes.length);

  return { failed: false, lines: ['ok: ' + matching + ' skills match', ...notes] };
});

export const check = Effect.fn('check')(function* () {
  const files = yield* FileSystem.FileSystem;
  const home = yield* files.realPath(yield* Config.String('HOME'));
  const { root, bundles } = yield* readCheckout();
  const folders = yield* findSkillFolders(home);
  let failed = false;

  if (folders.size === 0) {
    return yield* new CheckFailed({ message: 'No agent profiles in ' + home });
  }

  for (const [folder, users] of folders) {
    const used = users.length > 0 ? ', used by ' + users.join(', ') : '';
    const title = (folder + used).replaceAll(home + '/', '~/');

    const report = yield* checkFolder(root, bundles, folder).pipe(
      Effect.catch((error) =>
        Effect.succeed({ failed: true, lines: ['could not verify: ' + error.message] }),
      ),
    );

    failed ||= report.failed;
    yield* Console.log([title, ...report.lines].join('\n  '));
  }

  if (failed) {
    return yield* new CheckFailed({ message: 'Some skills need attention.' });
  }

  return undefined;
});
