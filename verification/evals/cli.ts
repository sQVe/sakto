import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, FileSystem, Stdio } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { compare, score } from './runner/record.ts';
import { InvalidRun, parseRunOptions, run } from './runner/run.ts';
import { loadSuite } from './runner/suite.ts';

const usage = 'Use run <skill> [options] | score <evidence-directory> | compare <skill>';

const main = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const [action, target, ...rest] = yield* stdio.args;
  const root = yield* (yield* FileSystem.FileSystem).realPath('.');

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

  if (action === 'compare' && rest.length === 0) {
    return yield* compare(root, target);
  }

  return yield* new InvalidRun({ message: usage });
});

NodeRuntime.runMain(main.pipe(Effect.provide([SecureRandom.layerWebCrypto, NodeServices.layer])));
