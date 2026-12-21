import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, FileSystem, Stdio } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { checkFreshness } from './runner/gate.ts';
import { compare, score } from './runner/record.ts';
import { InvalidRun, parseRunOptions, run } from './runner/run.ts';
import { loadSuite } from './runner/suite.ts';

const usage =
  'Use run <skill> [options] | score <evidence-directory> | compare <skill> [--baseline <run-id>] | check';

const check = Effect.fn('check')(function* (root: string) {
  const { problems, unsuited } = yield* checkFreshness(root);

  yield* Console.log('Judge by hand from transcripts: ' + unsuited.join(', ') + '.');

  if (problems.length > 0) {
    return yield* new InvalidRun({ message: problems.join('\n') });
  }

  return yield* Console.log('Every suite has a passing scorecard for its current version.');
});

const main = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const [action, target, ...rest] = yield* stdio.args;
  const root = yield* (yield* FileSystem.FileSystem).realPath('.');

  if (action === 'check' && target === undefined) {
    return yield* check(root);
  }

  if (target === undefined) {
    return yield* new InvalidRun({ message: usage });
  }

  if (action === 'run') {
    const options = parseRunOptions(rest);

    if (options instanceof InvalidRun) {
      return yield* options;
    }

    return yield* run(root, yield* loadSuite(root, target), options);
  }

  if (action === 'score' && rest.length === 0) {
    return yield* score(root, target);
  }

  const [flag, baseline, ...extra] = rest;
  const withBaseline = flag === '--baseline' && extra.length === 0;
  const comparable = rest.length === 0 || withBaseline;

  if (action === 'compare' && comparable) {
    return yield* compare(root, target, baseline);
  }

  return yield* new InvalidRun({ message: usage });
});

NodeRuntime.runMain(main.pipe(Effect.provide([SecureRandom.layerWebCrypto, NodeServices.layer])));
