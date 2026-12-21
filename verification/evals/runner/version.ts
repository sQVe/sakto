import { Effect, FileSystem, Schema } from 'effect';

import { digest } from '../plan.ts';
import { load } from '../prepare.ts';
import { journeyCases, journeyPath, loadSuite, suitePath } from './suite.ts';
import type { Case } from './suite.ts';

class MissingLab extends Schema.TaggedError<MissingLab, { readonly brand: unique symbol }>()(
  'MissingLab',
  { message: Schema.String },
) {}

export const caseHash = (journey: string, suite: string, inputs: string): string =>
  digest([journey, suite, inputs]);

// Fixtures and labs live outside the suite file, so the case hash covers what the suite loaded from
// them and the source of every hook.
const caseInputs = (item: Case): string =>
  JSON.stringify(item, (_, value: unknown) =>
    typeof value === 'function' ? String(value) : value,
  );

const moduleSources = Effect.fn('moduleSources')(function* (
  folder: string,
  declared: readonly string[],
) {
  const files = yield* FileSystem.FileSystem;
  const sources: Record<string, string> = {};
  const names = (yield* files.exists(folder)) ? yield* files.readDirectory(folder) : [];
  const modules = names.filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));
  const missing = declared.filter((module) => !modules.includes(module));

  if (missing.length > 0) {
    return yield* new MissingLab({ message: 'No lab module: ' + missing.join(', ') });
  }

  for (const module of modules.toSorted()) {
    sources[module] = yield* files.readFileString(folder + '/' + module);
  }

  return sources;
});

// Lab commands and hosted services import each other, so a suite that uses any lab depends on all
// of them.
const labSources = Effect.fn('labSources')(function* (root: string, cases: readonly Case[]) {
  if (!cases.some((item) => item.lab !== undefined)) {
    return {};
  }

  const commands = cases.flatMap((item) => Object.values(item.lab?.commands ?? {}));
  const hosted = cases.flatMap((item) => Object.values(item.lab?.hosted ?? {}));
  const labs = yield* moduleSources(root + '/verification/evals/labs', commands);
  const hosts = yield* moduleSources(root + '/verification/evals/hosts', hosted);

  return { labs, hosts };
});

// Suites share case helpers whose source a hook only names, so every suite depends on all of them.
const caseHelpers = Effect.fn('caseHelpers')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const folder = root + '/verification/evals/cases';
  const sources: Record<string, string> = {};

  if (!(yield* files.exists(folder))) {
    return sources;
  }

  const names = yield* files.readDirectory(folder);

  for (const name of names.filter((file) => file.endsWith('.ts')).toSorted()) {
    sources[name] = yield* files.readFileString(folder + '/' + name);
  }

  return sources;
});

export const skillVersion = Effect.fn('skillVersion')(function* (root: string, skill: string) {
  const files = yield* FileSystem.FileSystem;
  const loaded = yield* load(root, 'worktree', skill);
  const journey = yield* files.readFileString(root + '/' + journeyPath(skill));
  const suite = yield* files.readFileString(root + '/' + suitePath(skill));
  const { cases } = yield* loadSuite(root, skill);
  const labs = yield* labSources(root, cases);
  const helpers = yield* caseHelpers(root);
  const inputs = JSON.stringify({ cases: cases.map(caseInputs), labs, helpers });

  return {
    bundle: loaded.bundle,
    bundleHash: loaded.hash,
    caseHash: caseHash(journey, suite, inputs),
    journeyCases: journeyCases(journey),
    journey,
    suite,
    inputs,
  };
});
