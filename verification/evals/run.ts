import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, Stdio } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { InvalidPlan } from './plan.ts';
import { prepare } from './prepare.ts';
import { adapters, suites } from './registry.ts';
import { report } from './report.ts';
import { execute, preflight } from './session.ts';

const main = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const [action, target] = args;

  if (action === 'grade' && target !== undefined && args.length === 2) {
    const summary = yield* report(target, suites);

    return yield* Console.log(summary);
  }

  const suite = suites.find((item) => item.name === target);

  if (!suite || !['plan', 'smoke', 'run'].includes(action ?? '')) {
    return yield* new InvalidPlan({
      message: 'Use plan|smoke|run <suite> [options] or grade <directory>',
    });
  }

  const prepared = yield* prepare(args.slice(2), suite, adapters, '.');
  const summary = JSON.stringify(prepared.summary, null, 2);

  yield* Console.log(summary);

  if (action === 'smoke') {
    for (const group of prepared.groups) {
      yield* preflight(group);
    }
  }

  if (action === 'run') {
    yield* execute(prepared);
  }

  return undefined;
});

NodeRuntime.runMain(main.pipe(Effect.provide([SecureRandom.layerWebCrypto, NodeServices.layer])));
