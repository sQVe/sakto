import { parseArgs } from 'node:util';

import { Clock, Config, Console, Effect, FileSystem, Option, Schema } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { digest, load } from './bundle.ts';
import { resolveTools } from './sandbox.ts';
import { cellKey, dayOf, gradingRevision, trialFormat } from './scorecard.ts';
import type { Cell, Config as TrialConfig, Manifest, Trial } from './scorecard.ts';
import type { Suite } from './suite.ts';
import { runTrial } from './trial.ts';
import type { Bundles, Settings } from './trial.ts';
import { skillVersion } from './version.ts';

export interface RunOptions {
  caseId: string | undefined;
  without: boolean;
  base: string | undefined;
  repeat: number;
  settings: Settings;
}

export class InvalidRun extends Schema.TaggedError<InvalidRun, { readonly brand: unique symbol }>()(
  'InvalidRun',
  { message: Schema.String },
) {}

const maxRepeats = 10;

export const frozenJourney = 'journey.md';
export const frozenSuite = 'suite.ts';
export const frozenCases = 'cases.json';

const flags = {
  case: { type: 'string' },
  without: { type: 'boolean' },
  base: { type: 'string' },
  model: { type: 'string', default: 'claude-opus-5-5' },
  effort: { type: 'string', default: 'high' },
  repeat: { type: 'string', default: '1' },
  seconds: { type: 'string', default: '1800' },
} as const;

const readArgs = (args: readonly string[]) => {
  try {
    return parseArgs({ args: [...args], strict: true, options: flags });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return new InvalidRun({ message });
  }
};

export const parseRunOptions = (args: readonly string[]): RunOptions | InvalidRun => {
  const parsed = readArgs(args);

  if (parsed instanceof InvalidRun) {
    return parsed;
  }

  const { values } = parsed;
  const repeat = Number(values.repeat);
  const seconds = Number(values.seconds);
  const both = values.without === true && values.base !== undefined;

  if (both) {
    return new InvalidRun({ message: 'Choose --without or --base, not both.' });
  }

  if (values.base === 'worktree') {
    return new InvalidRun({ message: '--base needs a commit; the worktree is the candidate.' });
  }

  if (!Number.isInteger(repeat) || repeat < 1 || repeat > maxRepeats) {
    return new InvalidRun({ message: '--repeat must be 1 to ' + String(maxRepeats) + '.' });
  }

  if (!Number.isInteger(seconds) || seconds < 1) {
    return new InvalidRun({ message: '--seconds must be a positive whole number.' });
  }

  return {
    caseId: values.case,
    without: values.without === true,
    base: values.base,
    repeat,
    settings: { model: values.model, effort: values.effort, seconds } satisfies Settings,
  };
};

const skillNames = Effect.fn('skillNames')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const entries = yield* files.readDirectoryEntries(root + '/skills');

  return entries.filter((entry) => entry.type === 'Directory').map(({ name }) => name);
});

const command = Effect.fn('command')(function* (name: string, args: readonly string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Config.String('PATH');

  return (yield* spawner.string(ChildProcess.make(name, args, { env: { PATH: path } }))).trim();
});

export const configurations = Effect.fn('configurations')(function* (
  root: string,
  skill: string,
  candidate: Readonly<Record<string, string>>,
  options: RunOptions,
) {
  const bundles: Record<string, Readonly<Record<string, string>>> = {};

  for (const name of yield* skillNames(root)) {
    bundles[name] = name === skill ? candidate : (yield* load(root, 'worktree', name)).bundle;
  }

  const sets: { config: TrialConfig; bundles: Bundles }[] = [{ config: 'skill', bundles }];

  if (options.without) {
    const others = Object.entries(bundles).filter(([name]) => name !== skill);
    const rest = Object.fromEntries(others);

    sets.push({ config: 'without', bundles: rest });

    return { sets, base: { kind: 'without' } as const };
  }

  if (options.base === undefined) {
    return { sets, base: null };
  }

  const older = yield* load(root, options.base, skill);

  if (older.hash === digest(candidate)) {
    return yield* new InvalidRun({
      message:
        skill + ' is the same at ' + options.base + ' as in the worktree. Pick another base.',
    });
  }

  sets.push({ config: 'base', bundles: { ...bundles, [skill]: older.bundle } });

  return {
    sets,
    base: { kind: 'revision', commit: older.revision, bundleHash: older.hash } as const,
  };
});

const evidenceRoot = Effect.gen(function* () {
  const home = yield* Config.String('HOME');
  const data = yield* Config.option(Config.String('XDG_DATA_HOME'));

  return Option.getOrElse(data, () => home + '/.local/share') + '/sakto/evidence';
});

export const run = Effect.fn('run')(function* (root: string, suite: Suite, options: RunOptions) {
  const files = yield* FileSystem.FileSystem;
  const random = yield* SecureRandom.SecureRandom;
  const tools = yield* resolveTools;
  const version = yield* skillVersion(root, suite);
  const { sets, base } = yield* configurations(root, suite.skill, version.bundle, options);
  const catalog = sets[0]?.bundles ?? {};

  const cases = suite.cases.filter(
    (item) => options.caseId === undefined || item.id === options.caseId,
  );

  if (cases.length === 0) {
    return yield* new InvalidRun({ message: 'No case named ' + String(options.caseId) + '.' });
  }

  const now = new Date(yield* Clock.currentTimeMillis).toISOString();
  const runId = yield* random.uuidV4();

  const plan: Cell[] = [];

  for (let repeat = 1; repeat <= options.repeat; repeat++) {
    const order = repeat % 2 === 1 ? sets : sets.toReversed();

    for (const item of cases) {
      plan.push(...order.map(({ config }) => ({ case: item.id, config, repeat })));
    }
  }

  const directory = (yield* evidenceRoot) + '/' + dayOf(now) + '/' + suite.skill + '/' + runId;
  const dirty = (yield* command('git', ['-C', root, 'status', '--porcelain'])) !== '';

  const manifest: Manifest = {
    version: 1,
    runId,
    skill: suite.skill,
    date: now,
    grading: gradingRevision,
    skillCommit: yield* command('git', ['-C', root, 'rev-parse', 'HEAD']),
    dirty,
    bundleHash: version.bundleHash,
    caseHash: version.caseHash,
    catalogHash: digest(catalog),
    base,
    harness: 'claude-code',
    cliVersion: yield* command(tools.claude, ['--version']),
    ...options.settings,
    plan,
  };

  yield* files.makeDirectory(directory + '/trials', { recursive: true });
  const frozen = JSON.stringify(version.cases);

  yield* files.writeFileString(directory + '/' + frozenJourney, version.journey);
  yield* files.writeFileString(directory + '/' + frozenSuite, version.source);
  yield* files.writeFileString(directory + '/' + frozenCases, frozen);
  yield* files.writeFileString(directory + '/manifest.json', JSON.stringify(manifest, null, 2));
  yield* Console.log('Evidence: ' + directory);

  for (const cell of plan) {
    const item = cases.find(({ id }) => id === cell.case);
    const set = sets.find(({ config }) => config === cell.config);

    if (item === undefined || set === undefined) {
      continue;
    }

    const id = yield* random.uuidV4();
    const output = directory + '/trials/' + id;
    const result = yield* runTrial(item, set.bundles, options.settings, tools, output);
    const trial: Trial = { version: trialFormat, id, runId, ...cell, ...result };

    yield* files.writeFileString(output + '/trial.json', JSON.stringify(trial, null, 2));

    const status = result.turns.at(-1)?.status ?? 'error';

    yield* Console.log(cellKey(cell) + ': ' + status);
  }

  yield* Console.log('Score it with `pnpm run evals score ' + directory + '`.');

  return directory;
});
