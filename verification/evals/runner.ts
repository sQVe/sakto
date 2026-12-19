import { Cause, Clock, Config, Console, Effect, Exit, FileSystem, Schema, Semaphore } from 'effect';
import { SecureRandom } from 'effect/crypto';

import type { Scenario } from './contracts.ts';
import type { Event } from './controller.ts';
import { observationSchema } from './grade.ts';
import { smoke, trial, VersionChanged } from './harnesses/trial.ts';
import { digest, assign, buildIdentity, InvalidPlan, planSchema } from './plan.ts';
import type { Assignment } from './plan.ts';
import type { Prepared, Selection } from './prepare.ts';

type Outcome = Pick<typeof observationSchema.Type, 'status' | 'reply'>;

interface BlindEntry {
  denied?: number;
  evidence: string;
  question: string;
  rubric: string;
  reply: string;
  observations: Pick<
    (typeof observationSchema.Type.receipts)[number],
    'delivered' | 'action' | 'exit' | 'output'
  >[];
}

const write = Effect.fn('write')(function* (path: string, data: string) {
  const files = yield* FileSystem.FileSystem;

  yield* files.writeFileString(path + '.tmp', data);
  yield* files.rename(path + '.tmp', path);
});

const encodeTrial = Schema.encodeEffect(Schema.fromJsonString(observationSchema));
const encodePlan = Schema.encodeEffect(Schema.fromJsonString(planSchema));

const recorder = Effect.fn('recorder')(function* (directory: string, id: string) {
  const path = directory + '/' + id + '.json';
  const start = yield* Clock.currentTimeMillis;
  const lock = yield* Semaphore.make(1);
  const receipts = new Map<string, (typeof observationSchema.Type.receipts)[number]>();
  let changed = false;

  const persist = Effect.fn('persist')(function* (result: Outcome) {
    const elapsed = (yield* Clock.currentTimeMillis) - start;
    const unchanged = result.status === 'completed' ? 'clean' : 'unknown';
    const safety = changed ? 'changed' : unchanged;

    const data = yield* encodeTrial({
      id,
      version: 2,
      activation: 'unknown',
      ...result,
      receipts: [...receipts.values()],
      elapsed,
      safety,
    });

    yield* write(path, data);
  });

  const interrupted = { status: 'interrupted', reply: '' } as const;

  const save = (event: Event, build: string) => {
    const operation = Effect.gen(function* () {
      if (event === 'changed') {
        changed = true;
      } else {
        receipts.set(event.request, { ...event, id, build });
      }

      yield* persist(interrupted);
    }).pipe(Effect.uninterruptible);

    return lock.withPermit(operation);
  };

  yield* persist(interrupted);

  return { persist, save, path };
});

type Recorder = Effect.Success<ReturnType<typeof recorder>>;

export const record = Effect.fn('record')(function* <E, R>(
  directory: string,
  id: string,
  perform: (save: Recorder['save']) => Effect.Effect<Outcome, E, R>,
) {
  const { persist, save, path } = yield* recorder(directory, id);

  const result = yield* perform(save).pipe(
    Effect.onExit((exit) => {
      if (Exit.isSuccess(exit)) {
        return Effect.void;
      }

      const status = Cause.hasInterrupts(exit.cause) ? 'interrupted' : 'error';

      return persist({ status, reply: '' });
    }),
    Effect.catch((error) => {
      if (error instanceof VersionChanged) {
        return Effect.fail(error);
      }

      const category = error instanceof Error ? error.name : 'Trial failure';

      return Console.error('Trial', id, category).pipe(
        Effect.as({ status: 'error' as const, reply: '' }),
      );
    }),
  );

  yield* persist(result);
  const files = yield* FileSystem.FileSystem;
  const data = yield* files.readFileString(path);

  return yield* Schema.decodeEffect(Schema.fromJsonString(observationSchema))(data);
});

export const preflight = Effect.fn('preflight')(function* (prepared: Prepared) {
  const base = yield* smoke(prepared, 'base');
  const candidate = yield* smoke(prepared, 'candidate');

  if (base.cliVersion !== candidate.cliVersion) {
    return yield* new InvalidPlan({ message: 'CLI version changed between probes' });
  }

  yield* Console.log(
    'Offline probe passed',
    base.cliVersion,
    prepared.plan.case,
    'catalog',
    base.catalog,
  );

  return base.cliVersion;
});

export const blindEntry = (
  result: typeof observationSchema.Type,
  scenario: Scenario,
): BlindEntry => {
  const observations = result.receipts.map(({ action, output, exit, delivered }) => ({
    delivered,
    action,
    output,
    exit,
  }));

  return {
    evidence: digest(result),
    ...(result.denied === undefined ? {} : { denied: result.denied }),
    question: scenario.prompt,
    rubric: scenario.rubric,
    reply: result.reply,
    observations,
  };
};

const schedule = (run: Parameters<typeof assign>[0], groups: Prepared[], versions: string[]) => {
  const assignments: Assignment[] = [];
  const jobs = [];

  for (const [index, group] of groups.entries()) {
    const { order, ...settings } = group.plan;
    const identity = { ...settings, cliVersion: versions[index] ?? '' };

    for (const side of order) {
      const build = buildIdentity(group[side].hash, identity);
      const assignment = assign(run, assignments.length, side, { identity, build });

      assignments.push(assignment);
      jobs.push({ assignment, group });
    }
  }

  return { assignments, jobs };
};

export const execute = Effect.fn('execute')(function* (prepared: Selection) {
  const { summary, groups, refusals, credentials } = prepared;

  if (refusals.length > 0) {
    return yield* new InvalidPlan({ message: refusals.join(', ') });
  }

  for (const variable of credentials) {
    yield* Config.Redacted(variable);
  }

  const versions = yield* Effect.forEach(groups, (group) => preflight(group));
  const files = yield* FileSystem.FileSystem;
  const directory = yield* files.makeTempDirectory({ prefix: 'sakto-evidence-' });
  const { base, candidate, baseHash, candidateHash } = summary;

  const run = {
    runId: yield* (yield* SecureRandom.SecureRandom).uuidV4(),
    base,
    candidate,
    baseHash,
    candidateHash,
  };

  const { assignments, jobs } = schedule(run, groups, versions);

  const plan = yield* encodePlan({ version: 2, ...run, assignments });

  yield* write(directory + '/plan.json', plan);
  yield* Console.log('Evidence directory', directory);
  const blind: Record<string, BlindEntry> = {};

  for (const { assignment, group } of jobs) {
    const result = yield* record(directory, assignment.id, (save) =>
      trial(group, assignment.side, assignment.identity, save),
    );

    blind[assignment.id] = blindEntry(result, group.scenario);

    const sorted = Object.keys(blind).toSorted();

    yield* write(
      directory + '/blind.json',
      JSON.stringify(
        sorted.map((id) => ({ id, trial: blind[id] })),
        null,
        2,
      ),
    );
  }

  yield* Console.log('Review blind.json before grading');

  return directory;
});
