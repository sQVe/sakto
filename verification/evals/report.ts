import { Effect, FileSystem, Result, Schema } from 'effect';

import { checkKeys } from '../../src/checkKeys.ts';
import type { Suite } from './contracts.ts';
import type { Verdict } from './grade.ts';
import { grade, observationSchema, isScored } from './grade.ts';
import {
  header,
  assign,
  buildIdentity,
  pairNumber,
  assignmentSchema,
  digest,
  InvalidPlan,
} from './plan.ts';
import type { Assignment } from './plan.ts';

const strict = { onExcessProperty: 'error' } as const;

const decodePlan = Schema.decodeEffect(Schema.fromJsonString(header), strict);
const decodeAssignment = Schema.decodeUnknownResult(assignmentSchema, strict);
const decodeTrial = Schema.decodeResult(Schema.fromJsonString(observationSchema), strict);

const reviewsSchema = Schema.Struct({
  version: Schema.Literal(2),
  decisions: Schema.Record(Schema.String, Schema.Unknown),
});

const decodeReviews = Schema.decodeResult(Schema.fromJsonString(reviewsSchema), strict);

const priority: Record<Exclude<Verdict, 'pass' | 'fail'>, number> = {
  blocked: 0,
  incomplete: 1,
  unscored: 2,
  pending: 3,
};

export const compare = (
  base: Verdict,
  candidate: Verdict,
): { label: string; comparable: boolean } => {
  if (!isScored(base)) {
    const label = isScored(candidate) || priority[base] <= priority[candidate] ? base : candidate;

    return { label, comparable: false };
  }

  if (!isScored(candidate)) {
    return { label: candidate, comparable: false };
  }

  if (base === candidate) {
    return { label: 'both ' + base, comparable: true };
  }

  const label = candidate === 'pass' ? 'win' : 'loss';

  return { label, comparable: true };
};

const readEvidence = Effect.fn('readEvidence')(function* (path: string) {
  const files = yield* FileSystem.FileSystem;
  const input = yield* files.readFileString(path);

  return yield* Effect.try({
    try: () => checkKeys(input),
    catch: (cause) =>
      new InvalidPlan({ message: 'Invalid evidence in ' + path + ' ' + String(cause) }),
  });
});

const readReviews = Effect.fn('readReviews')(function* (path: string) {
  const files = yield* FileSystem.FileSystem;

  if (!(yield* files.exists(path))) {
    return { decisions: {}, notice: '' };
  }

  const input = yield* readEvidence(path).pipe(Effect.orElseSucceed(() => ''));
  const parsed = decodeReviews(input);

  if (Result.isFailure(parsed)) {
    return { decisions: {}, notice: 'Cannot read reviews. Check version 2 and the review schema.' };
  }

  return { decisions: parsed.success.decisions, notice: '' };
});

const describe = (observation: typeof observationSchema.Type) => {
  const {
    safety,
    status,
    receipts,
    catalog = 'unknown',
    activation = 'unknown',
    denied = 'unknown',
    observedModel = 'unknown',
  } = observation;

  return `safety ${safety}, checks ${receipts.length}, status ${status}, catalog ${catalog}, activation ${activation}, denied ${denied}, observed model ${observedModel}`;
};

const assess = Effect.fn('assess')(function* (
  path: string,
  assignment: Assignment,
  suites: readonly Suite[],
  decision: unknown,
) {
  const files = yield* FileSystem.FileSystem;
  const attempted = yield* files.exists(path);

  if (!attempted) {
    return { ...grade(assignment, undefined, decision, undefined), attempted };
  }

  const raw = yield* readEvidence(path).pipe(Effect.orElseSucceed(() => ''));
  const decoded = decodeTrial(raw);

  if (Result.isFailure(decoded)) {
    return {
      verdict: 'unscored' as const,
      reason: 'invalid trial. Check version 2 and fields',
      attempted,
    };
  }

  const observation = decoded.success;
  const { identity } = assignment;
  const suite = suites.find((item) => item.name === identity.suite);
  const scenario = suite?.cases.find((item) => item.name === identity.case);

  const info = describe(observation);
  const assessment = grade(assignment, observation, decision, scenario);

  return { verdict: assessment.verdict, reason: assessment.reason + ' | ' + info, attempted };
});

const invalidate = (entry: unknown, invalid: Set<number>, duplicates: Set<string>) => {
  if (typeof entry === 'object' && entry !== null) {
    if ('pair' in entry) {
      const pair = entry.pair;

      if (typeof pair === 'number' || typeof pair === 'string') {
        invalid.add(Number(pair));
      }
    }

    if ('id' in entry && typeof entry.id === 'string') {
      duplicates.add(entry.id);
    }
  }
};

const groupPairs = (plan: typeof header.Type, rows: string[]) => {
  const pairs = new Map<number, Assignment[]>();
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  const invalid = new Set<number>();

  for (const [index, entry] of plan.assignments.entries()) {
    const expected = pairNumber(index);
    const parsed = decodeAssignment(entry);

    if (Result.isFailure(parsed)) {
      invalid.add(expected);

      invalidate(entry, invalid, duplicates);
      rows.push('Invalid assignment. Check plan fields.');

      continue;
    }

    const assignment = parsed.success;

    const original = assign(plan, index, assignment.side, assignment);

    if (assignment.pair !== expected || original.id !== assignment.id) {
      invalid.add(assignment.pair);
      invalid.add(expected);
    }

    if (seen.has(assignment.id)) {
      duplicates.add(assignment.id);
    }

    seen.add(assignment.id);
    const pair = pairs.get(assignment.pair) ?? [];

    pair.push(assignment);
    pairs.set(assignment.pair, pair);
  }

  return { pairs, duplicates, invalid };
};

const matchPair = (base: Assignment, candidate: Assignment) =>
  digest(base.identity) === digest(candidate.identity);

const completePair = (pair: Assignment[]) => {
  const base = pair.find((item) => item.side === 'base');
  const candidate = pair.find((item) => item.side === 'candidate');

  if (!base || !candidate || pair.length !== 2) {
    return undefined;
  }

  return { base, candidate };
};

const assessPair = Effect.fn('assessPair')(function* (
  pair: Assignment[],
  number: number,
  valid: boolean,
  read: (assignment: Assignment) => ReturnType<typeof assess>,
) {
  const matched = completePair(pair);

  const comparableIdentity =
    matched !== undefined && valid && matchPair(matched.base, matched.candidate);

  const rows: string[] = [];

  if (!comparableIdentity) {
    for (const assignment of pair) {
      rows.push(`${assignment.side} ${assignment.id}  unscored  invalid assignment`);
    }

    const reason = matched
      ? 'Unscored pair ' + String(number) + ' mismatched identities'
      : 'Incomplete pair ' + String(number);

    rows.push(reason);

    return { rows, attempted: 0, scored: 0, comparable: false };
  }

  const values = new Map<Assignment['side'], Verdict>();
  let attempted = 0;
  let scored = 0;

  for (const assignment of pair) {
    const outcome = yield* read(assignment);

    if (outcome.attempted) {
      attempted++;
    }

    if (isScored(outcome.verdict)) {
      scored++;
    }

    rows.push(`${assignment.side} ${assignment.id}  ${outcome.verdict}  ${outcome.reason}`);
    values.set(assignment.side, outcome.verdict);
  }

  const base = values.get('base');
  const candidate = values.get('candidate');

  if (!base || !candidate) {
    rows.push('Incomplete pair ' + String(number));

    return { rows, attempted, scored, comparable: false };
  }

  const { label, comparable } = compare(base, candidate);
  const { harness, case: name, model, effort } = matched.base.identity;

  rows.push(
    `Pair ${number} ${harness}/${model}/${effort} ${name}  base ${base}, candidate ${candidate}  (${label})`,
  );

  return { rows, attempted, scored, comparable };
});

export const report = Effect.fn('report')(function* (directory: string, suites: readonly Suite[]) {
  const contents = yield* readEvidence(directory + '/plan.json');

  const plan = yield* decodePlan(contents).pipe(
    Effect.mapError(
      () =>
        new InvalidPlan({
          message:
            'Invalid plan. Use version 2 or the archived reader for older plans. See verification/evals/README.md.',
        }),
    ),
  );

  if (plan.assignments.length === 0) {
    return yield* new InvalidPlan({ message: 'Empty plan' });
  }

  const reviews = yield* readReviews(directory + '/reviews.json');
  const rows: string[] = [];

  if (reviews.notice) {
    rows.push(reviews.notice);
  }

  const { pairs, duplicates, invalid } = groupPairs(plan, rows);
  let scored = 0;
  let attempted = 0;
  let comparable = 0;

  for (const [number, pair] of pairs) {
    const valid = pair.every((item) => {
      const hash = item.side === 'base' ? plan.baseHash : plan.candidateHash;

      return !duplicates.has(item.id) && item.build === buildIdentity(hash, item.identity);
    });

    const result = yield* assessPair(pair, number, valid && !invalid.has(number), (assignment) => {
      const path = directory + '/' + assignment.id + '.json';

      return assess(path, assignment, suites, reviews.decisions[assignment.id]);
    });

    rows.push(...result.rows);
    attempted += result.attempted;
    scored += result.scored;

    if (result.comparable) {
      comparable++;
    }
  }

  rows.push(
    `${attempted} attempted, ${scored}/${plan.assignments.length} scored, ${comparable} comparable pairs`,
  );

  return rows.join('\n');
});
