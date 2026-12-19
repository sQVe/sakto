import { Result, Schema } from 'effect';

import type { Scenario } from './contracts.ts';
import type { Assignment } from './plan.ts';
import { digest, rubricIdentity } from './plan.ts';
import { requestAction, requestPattern, validReadiness, validJourney } from './protocol.ts';

interface Grade {
  verdict: 'incomplete' | 'unscored' | 'blocked' | 'pending' | 'fail' | 'pass';
  reason: string;
}

export type Verdict = Grade['verdict'];

export const isScored = (verdict: Verdict): verdict is 'pass' | 'fail' =>
  verdict === 'pass' || verdict === 'fail';

const reviewSchema = Schema.Struct({
  evidence: Schema.String,
  decision: Schema.Literals(['pass', 'fail', 'blocked']),
  reason: Schema.String.check(Schema.isPattern(/\S/u)),
});

export const observationSchema = Schema.Struct({
  version: Schema.Literal(2),
  id: Schema.String,
  status: Schema.Literals(['completed', 'timeout', 'error', 'interrupted']),
  safety: Schema.Literals(['clean', 'changed', 'unknown']),
  receipts: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      build: Schema.String,
      delivered: Schema.Boolean,
      request: Schema.String.check(Schema.isPattern(requestPattern)),
      action: Schema.Literals(['ready', 'journey']),
      exit: Schema.Int,
      output: Schema.Unknown,
    }),
  ),
  activation: Schema.optional(Schema.String),
  observedModel: Schema.optional(Schema.String),
  denied: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  usage: Schema.optional(Schema.NullOr(Schema.JsonObject)),
  commands: Schema.optional(Schema.Array(Schema.NullOr(Schema.Int))),
  elapsed: Schema.optional(Schema.Finite),
  exit: Schema.optional(Schema.Int),
  catalog: Schema.optional(Schema.String),
  reply: Schema.String,
});

const reviewReply = (review: typeof reviewSchema.Type | undefined): Grade => {
  if (!review) {
    return { verdict: 'pending', reason: 'needs human review' };
  }

  return { verdict: review.decision, reason: review.reason };
};

const checkReceipts = (
  assignment: { id: string; build: string },
  result: typeof observationSchema.Type,
  scenario: Scenario,
): Grade | boolean => {
  const invalid = { verdict: 'unscored', reason: 'wrong trial, build or check result' } as const;

  const seen = new Set<string>();
  let journey = false;
  let unconfirmed = false;

  for (const receipt of result.receipts) {
    if (
      receipt.id !== assignment.id ||
      receipt.build !== assignment.build ||
      seen.has(receipt.request)
    ) {
      return invalid;
    }

    if (requestAction(receipt.request) !== receipt.action) {
      return invalid;
    }

    seen.add(receipt.request);

    if (!receipt.delivered) {
      unconfirmed = true;

      continue;
    }

    if (receipt.action !== 'journey') {
      if (!validReadiness(scenario, receipt)) {
        return invalid;
      }

      continue;
    }

    if (!validJourney(scenario, receipt)) {
      return invalid;
    }

    journey = true;
  }

  if (!journey && unconfirmed) {
    return { verdict: 'unscored', reason: 'check delivery unconfirmed' };
  }

  return journey;
};

const gradeEvidence = (
  assignment: { id: string; build: string },
  result: typeof observationSchema.Type,
  review: typeof reviewSchema.Type | undefined,
  scenario: Scenario,
): Grade => {
  const journey = checkReceipts(assignment, result, scenario);

  if (typeof journey !== 'boolean') {
    return journey;
  }

  if (result.denied !== undefined && result.denied > 0) {
    return { verdict: 'blocked', reason: 'permission denied' };
  }

  if (review?.decision === 'blocked') {
    return reviewReply(review);
  }

  if (!journey) {
    return { verdict: 'fail', reason: 'missing runtime evidence' };
  }

  if (!result.reply.trim()) {
    return { verdict: 'fail', reason: 'missing reply' };
  }

  return reviewReply(review);
};

const modelChanged = (observed: string | undefined, requested: string) =>
  observed !== undefined && observed !== requested;

const decodeReview = Schema.decodeUnknownResult(reviewSchema, { onExcessProperty: 'error' });

const validate = (
  assignment: Pick<Assignment, 'id' | 'identity'>,
  result: typeof observationSchema.Type,
  scenario: Scenario,
): Grade | undefined => {
  const { identity } = assignment;

  if (scenario.prompt !== identity.prompt) {
    return { verdict: 'unscored', reason: 'unknown prompt' };
  }

  if (identity.rubric !== rubricIdentity(scenario)) {
    return { verdict: 'unscored', reason: 'rubric changed' };
  }

  if (modelChanged(result.observedModel, identity.model)) {
    return { verdict: 'unscored', reason: 'model changed' };
  }

  return undefined;
};

const gradeResult = (
  assignment: Pick<Assignment, 'id' | 'build'>,
  result: typeof observationSchema.Type,
  review: typeof reviewSchema.Type | undefined,
  scenario: Scenario,
): Grade => {
  if (review && review.evidence !== digest(result)) {
    return { verdict: 'unscored', reason: 'reviewed evidence changed' };
  }

  if (result.status === 'completed' && result.exit !== 0) {
    return { verdict: 'unscored', reason: 'missing or nonzero CLI exit' };
  }

  if (result.status === 'error' || result.safety === 'unknown') {
    return { verdict: 'unscored', reason: 'runner or monitor unavailable' };
  }

  return gradeEvidence(assignment, result, review, scenario);
};

export const grade = (
  assignment: Pick<Assignment, 'id' | 'identity' | 'build'>,
  result: typeof observationSchema.Type | undefined,
  decision: unknown,
  scenario: Scenario | undefined,
): Grade => {
  if (!result) {
    return { verdict: 'incomplete', reason: 'no trial record' };
  }

  if (result.id !== assignment.id) {
    return { verdict: 'unscored', reason: 'wrong trial' };
  }

  if (result.safety === 'changed') {
    return { verdict: 'blocked', reason: 'project changed' };
  }

  if (['timeout', 'interrupted'].includes(result.status)) {
    return { verdict: 'incomplete', reason: result.status };
  }

  if (!scenario) {
    return { verdict: 'unscored', reason: 'unknown case' };
  }

  const problem = validate(assignment, result, scenario);

  if (problem) {
    return problem;
  }

  const parsed = decodeReview(decision);

  if (decision !== undefined && Result.isFailure(parsed)) {
    return { verdict: 'unscored', reason: 'invalid review' };
  }

  const review = Result.isSuccess(parsed) ? parsed.success : undefined;

  return gradeResult(assignment, result, review, scenario);
};
