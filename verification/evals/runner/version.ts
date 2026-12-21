import { Effect, FileSystem, Struct } from 'effect';

import { digest, load } from './bundle.ts';
import { journeyPath, journeyRows, suitePath } from './suite.ts';
import type { Suite } from './suite.ts';

// Full-line comments stay out, so explaining a check needs no rerun.
const code = (source: string) =>
  source
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');

// Each case as the runner sees it, with the fixture files it writes. The source holds its checks.
export const parsedCases = (suite: Suite): unknown[] =>
  suite.cases.map((item) => Struct.omit(item, ['checks']));

// What a scorecard was run against: the journey's case rows, the suite's code and its cases.
// Journey prose stays out.
export const caseHash = (journey: string, source: string, cases: readonly unknown[]): string =>
  digest({ rows: journeyRows(journey), source: code(source), cases });

export const skillVersion = Effect.fn('skillVersion')(function* (root: string, suite: Suite) {
  const files = yield* FileSystem.FileSystem;
  const loaded = yield* load(root, 'worktree', suite.skill);
  const journey = yield* files.readFileString(root + '/' + journeyPath(suite.skill));
  const source = yield* files.readFileString(root + '/' + suitePath(suite.skill));
  const cases = parsedCases(suite);

  return {
    bundle: loaded.bundle,
    bundleHash: loaded.hash,
    caseHash: caseHash(journey, source, cases),
    cases,
    journey,
    source,
  };
});
