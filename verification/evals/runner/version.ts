import { Effect, FileSystem } from 'effect';

import { digest } from '../plan.ts';
import { load } from '../prepare.ts';
import { journeyCases, journeyPath, loadSuite, suitePath } from './suite.ts';
import type { Case } from './suite.ts';

export const caseHash = (journey: string, suite: string, inputs: string): string =>
  digest([journey, suite, inputs]);

// Fixtures and lab commands live outside the suite file, so the case hash covers what the suite
// loaded from them and the source of every hook.
const caseInputs = (item: Case): string =>
  JSON.stringify(item, (_, value: unknown) =>
    typeof value === 'function' ? String(value) : value,
  );

const labSources = Effect.fn('labSources')(function* (root: string, cases: readonly Case[]) {
  const files = yield* FileSystem.FileSystem;
  const modules = new Set(cases.flatMap((item) => Object.values(item.lab?.commands ?? {})));
  const sources: Record<string, string> = {};

  for (const module of [...modules].toSorted()) {
    sources[module] = yield* files.readFileString(root + '/verification/evals/labs/' + module);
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
  const inputs = JSON.stringify({ cases: cases.map(caseInputs), labs });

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
