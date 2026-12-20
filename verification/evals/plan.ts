import { createHash } from 'node:crypto';

import { Schema } from 'effect';

import type { Scenario } from './contracts.ts';

const sideSchema = Schema.Literals(['base', 'candidate']);

export type Side = typeof sideSchema.Type;

const identitySchema = Schema.Struct({
  suite: Schema.String,
  case: Schema.String,
  harness: Schema.String,
  model: Schema.String,
  effort: Schema.String,
  seconds: Schema.Int,
  prompt: Schema.String,
  driverHash: Schema.String,
  fixtureHash: Schema.String,
  rubric: Schema.String,
  cliVersion: Schema.String,
});

export const assignmentSchema = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  build: Schema.String,
  side: sideSchema,
  pair: Schema.Int,
  identity: identitySchema,
});

export type Assignment = typeof assignmentSchema.Type;

const planFields = {
  version: Schema.Literal(2),
  runId: Schema.String.check(Schema.isNonEmpty()),
  base: Schema.String,
  candidate: Schema.String,
  baseHash: Schema.String,
  candidateHash: Schema.String,
};

export const header = Schema.Struct({ ...planFields, assignments: Schema.Array(Schema.Unknown) });

export const planSchema = Schema.Struct({
  ...planFields,
  assignments: Schema.Array(assignmentSchema),
});

export class InvalidPlan extends Schema.TaggedError<
  InvalidPlan,
  { readonly brand: unique symbol }
>()('InvalidPlan', { message: Schema.String }) {}

export const order = (repeat: number, first: boolean): Side[] => {
  const sides: Side[] = [];

  for (let pair = 0; pair < repeat; pair++) {
    if ((pair % 2 === 0) === first) {
      sides.push('base', 'candidate');
    } else {
      sides.push('candidate', 'base');
    }
  }

  return sides;
};

export const digest = (value: unknown): string => {
  const encoded = JSON.stringify(value, (_, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return item;
    }

    const fields = Object.entries(item).toSorted(([left], [right]) => {
      if (left === right) {
        return 0;
      }

      return left < right ? -1 : 1;
    });

    return Object.fromEntries(fields);
  });

  return createHash('sha256').update(encoded).digest('hex');
};

export const buildIdentity = (hash: string, identity: Assignment['identity']): string =>
  digest([hash, identity.fixtureHash, identity]);

const gradingRevision = 2;

export const rubricIdentity = (scenario: Scenario): string =>
  digest([gradingRevision, scenario.rubric, scenario.expected, scenario.readiness?.revision]);

export const pairNumber = (index: number): number => Math.floor(index / 2) + 1;

export const assign = (
  run: Pick<typeof header.Type, 'runId' | 'base' | 'candidate' | 'baseHash' | 'candidateHash'>,
  index: number,
  side: Side,
  details: Pick<Assignment, 'build' | 'identity'>,
): Assignment => ({
  id: digest([
    run.runId,
    run.base,
    run.candidate,
    run.baseHash,
    run.candidateHash,
    index,
    side,
    details.build,
  ]),
  pair: pairNumber(index),
  side,
  build: details.build,
  identity: details.identity,
});

const monitorPhase = 3;
const probe = 20;
const request = 35;
const overhead = 10;

export const limits = {
  session: 360,
  monitorPhase,
  probe,
  request,
  smoke: 2 * monitorPhase + probe + 2 * request + overhead,
};
