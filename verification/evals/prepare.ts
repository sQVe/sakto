import { parseArgs } from 'node:util';

import { Effect, FileSystem, Random } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { bundleSkill, readSource } from '../../src/guidance.ts';
import type { Adapter, Scenario, Suite } from './contracts.ts';
import { limits, rubricIdentity, digest, order, InvalidPlan } from './plan.ts';

export type Prepared = Selection['groups'][number];

interface BudgetGroup {
  adapter: Adapter;
  plan: { seconds: number; order: readonly string[] };
}

const valueOption = { type: 'string' } as const;

const maxRepeats = 10;

const options = {
  base: { ...valueOption, default: 'HEAD' },
  candidate: { ...valueOption, default: 'worktree' },
  model: { ...valueOption, default: 'default' },
  effort: { ...valueOption, default: 'high' },
  repeat: valueOption,
  harness: valueOption,
  case: valueOption,
  'allow-identical': { type: 'boolean' },
} as const;

const parse = Effect.fn('parse')(function* (args: readonly string[]) {
  const parsed = yield* Effect.try({
    try: () => parseArgs({ args: [...args], options }),
    catch: (error) => new InvalidPlan({ message: String(error) }),
  });

  const { values } = parsed;
  const repeat = Number(values.repeat ?? 2);

  if (!Number.isSafeInteger(repeat) || repeat < 1 || repeat > maxRepeats) {
    return yield* new InvalidPlan({ message: 'Use --repeat 1 through 10' });
  }

  const effort = values.effort;

  const model = values.model;

  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/u.test(model)) {
    return yield* new InvalidPlan({ message: 'Invalid model name' });
  }

  return {
    repeat,
    harness: values.harness,
    caseName: values.case,
    model,
    effort,
    base: values.base,
    candidate: values.candidate,
    allowIdentical: values['allow-identical'] ?? false,
  };
});

const git = Effect.fn('git')(function* (root: string, args: string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const output = yield* spawner.string(ChildProcess.make('git', args, { cwd: root }));

  if (!output) {
    return yield* new InvalidPlan({ message: 'Cannot read ' + args.join(' ') });
  }

  return output;
});

const committedSource = Effect.fn('committedSource')(function* (
  root: string,
  revision: string,
  source: string,
) {
  const entry = yield* git(root, ['ls-tree', revision, '--', source]);

  if (!/^100(?:644|755) blob /u.test(entry)) {
    return yield* new InvalidPlan({ message: 'Linked guidance must be a regular file: ' + source });
  }

  return yield* git(root, ['show', revision + ':' + source]);
});

export const load = Effect.fn('load')(function* (root: string, ref: string, name: string) {
  const worktree = ref === 'worktree';

  const revision = worktree
    ? ref
    : (yield* git(root, ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'])).trim();

  const loaded = worktree
    ? yield* bundleSkill(name, (source) => readSource(root, source))
    : yield* bundleSkill(name, (source) => committedSource(root, revision, source));

  const { bundle, description } = loaded;

  return { revision, bundle, description, hash: digest(bundle) };
});

const select = <T extends { name: string }>(
  items: readonly T[],
  name: string | undefined,
): readonly T[] => {
  if (name === undefined) {
    return items.slice(0, 1);
  }

  return name === 'all' ? items : items.filter((item) => item.name === name);
};

const fixtureFor = Effect.fn('fixtureFor')(function* (
  root: string,
  suite: string,
  scenario: Scenario,
) {
  const files = yield* FileSystem.FileSystem;
  const fixture: Record<string, string> = {};

  for (const [target, source] of Object.entries(scenario.files)) {
    fixture[target] = yield* files.readFileString(
      root + '/verification/evals/' + suite + '/fixtures/' + source,
    );
  }

  const driver = yield* files.readFileString(root + '/verification/evals/' + scenario.driver);

  return { fixture, driverHash: digest(driver), fixtureHash: digest(fixture) };
});

const matrix = (harnesses: readonly Adapter[], efforts: string[]) => {
  const omissions = new Set<string>();

  const configurations = [];

  for (const adapter of harnesses) {
    if (efforts.length > 1) {
      const excluded = adapter.efforts.filter((effort) => !efforts.includes(effort));

      for (const effort of excluded) {
        omissions.add(adapter.name + ': ' + effort + ' excluded from regression matrix');
      }
    }

    if (!adapter.catalog) {
      omissions.add(adapter.name + ': catalog unknown');
    }

    for (const effort of efforts) {
      if (!adapter.efforts.includes(effort)) {
        omissions.add(adapter.name + ': unsupported effort ' + effort);

        continue;
      }

      configurations.push({ adapter, effort });
    }
  }

  return { configurations, omissions };
};

const budget = (groups: readonly BudgetGroup[]) => {
  let sessions = 0;
  let seconds = 0;

  for (const { plan } of groups) {
    sessions += plan.order.length;
    seconds += plan.seconds * plan.order.length;
  }

  return {
    sessions,
    seconds,
    preflightSeconds: groups.length * 2 * limits.smoke,
    probeSeconds: sessions * limits.probe,
  };
};

const summarize = (groups: readonly BudgetGroup[], identical: boolean, allowIdentical: boolean) => {
  const credentials = new Set<string>();
  const unavailable = new Set<string>();

  const eligible = groups.filter(({ adapter }) => {
    if (!adapter.credential) {
      unavailable.add(adapter.name + ': live credential isolation unavailable');

      return false;
    }

    credentials.add(adapter.credential.variable);

    return true;
  });

  const refusals = [...unavailable];

  if (identical && !allowIdentical) {
    refusals.unshift(
      'Identical skill bundles. Use --allow-identical only for repeatability checks.',
    );
  }

  const requested = budget(groups);
  const live = budget(eligible);
  const runnableSessions = refusals.length === 0 ? requested.sessions : 0;

  return {
    credentials,
    unavailable,
    refusals,
    totals: {
      ...requested,
      liveSessions: live.sessions,
      eligibleSeconds: live.seconds,
      eligibleProbeSeconds: live.probeSeconds,
      eligiblePreflightSeconds: live.preflightSeconds,
      runnableSessions,
    },
  };
};

export const prepare = Effect.fn('prepare')(function* (
  args: readonly string[],
  suite: Suite,
  adapters: readonly Adapter[],
  root: string,
) {
  const config = yield* parse(args);
  const cases = select(suite.cases, config.caseName);
  const harnesses = select(adapters, config.harness);

  if (cases.length === 0) {
    return yield* new InvalidPlan({ message: 'Unknown case: ' + config.caseName });
  }

  if (harnesses.length === 0) {
    return yield* new InvalidPlan({ message: 'Unknown harness: ' + config.harness });
  }

  if (harnesses.length > 1 && config.model !== 'default') {
    return yield* new InvalidPlan({ message: 'Select one harness for a model override' });
  }

  const files = yield* FileSystem.FileSystem;
  const checkout = yield* files.realPath(root);
  const base = yield* load(checkout, config.base, suite.name);
  const candidate = yield* load(checkout, config.candidate, suite.name);
  const efforts = config.effort === 'all' ? ['low', 'high'] : [config.effort];
  const groups = [];
  const { configurations, omissions } = matrix(harnesses, efforts);

  for (const scenario of cases) {
    const { fixture, fixtureHash, driverHash } = yield* fixtureFor(root, suite.name, scenario);

    for (const { adapter, effort } of configurations) {
      const model = config.model === 'default' ? adapter.model(effort) : config.model;
      const first = yield* Random.nextBoolean;
      const sides = order(config.repeat, first);

      const plan = {
        suite: suite.name,
        harness: adapter.name,
        case: scenario.name,
        prompt: scenario.prompt,
        model,
        effort,
        seconds: limits.session,
        fixtureHash,
        driverHash,
        rubric: rubricIdentity(scenario),
        order: sides,
      };

      groups.push({ scenario, adapter, fixture, plan, base, candidate });
    }
  }

  if (groups.length === 0) {
    return yield* new InvalidPlan({ message: [...omissions].join(', ') });
  }

  const identical = base.hash === candidate.hash;

  const { credentials, unavailable, refusals, totals } = summarize(
    groups,
    identical,
    config.allowIdentical,
  );

  const plans = groups.map((group) => group.plan);

  const summary = {
    base: base.revision,
    candidate: candidate.revision,
    baseHash: base.hash,
    candidateHash: candidate.hash,
    identical,
    ...totals,
    groups: plans,
    omissions: [...omissions, ...unavailable],
    capabilities: 'unprobed',
  };

  return { groups, summary, refusals, credentials };
});

export type Selection = Effect.Success<ReturnType<typeof prepare>>;
