import { Effect, FileSystem } from 'effect';

import { digest } from '../plan.ts';
import { load } from '../prepare.ts';
import { journeyCases, journeyPath, suitePath } from './suite.ts';

const caseHash = (journey: string, suite: string): string => digest([journey, suite]);

export const skillVersion = Effect.fn('skillVersion')(function* (root: string, skill: string) {
  const files = yield* FileSystem.FileSystem;
  const loaded = yield* load(root, 'worktree', skill);
  const journey = yield* files.readFileString(root + '/' + journeyPath(skill));
  const suite = yield* files.readFileString(root + '/' + suitePath(skill));

  return {
    bundle: loaded.bundle,
    bundleHash: loaded.hash,
    caseHash: caseHash(journey, suite),
    journeyCases: journeyCases(journey),
    journey,
    suite,
  };
});
