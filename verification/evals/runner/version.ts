import { Effect, FileSystem } from 'effect';

import { digest, load } from './bundle.ts';
import { journeyPath, journeyRows } from './suite.ts';
import type { JourneyRow, Suite } from './suite.ts';

export interface CaseIdentity {
  rows: readonly JourneyRow[];
  cases: readonly unknown[];
}

// What a scorecard was run against: the journey's case rows and each case as the runner sees it,
// with the fixture files it writes and its checks' source. Journey prose stays out.
export const caseIdentity = (journey: string, suite: Suite): CaseIdentity => ({
  rows: journeyRows(journey),
  cases: suite.cases.map(({ checks, ...item }) => ({
    ...item,
    checks: checks?.toString() ?? null,
  })),
});

export const skillVersion = Effect.fn('skillVersion')(function* (root: string, suite: Suite) {
  const files = yield* FileSystem.FileSystem;
  const loaded = yield* load(root, 'worktree', suite.skill);
  const journey = yield* files.readFileString(root + '/' + journeyPath(suite.skill));
  const identity = caseIdentity(journey, suite);

  return {
    bundle: loaded.bundle,
    bundleHash: loaded.hash,
    caseHash: digest(identity),
    identity,
    journey,
  };
});
