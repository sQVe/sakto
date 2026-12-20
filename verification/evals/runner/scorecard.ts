import { Schema } from 'effect';

import { digest } from '../plan.ts';

export interface BlindTrial {
  id: string;
  case: string;
  evidence: string;
  turns: { prompt: string; reply: string }[];
  checks: Readonly<Record<string, boolean>>;
  status: string;
  patch: string;
}

const text = Schema.String;
const configs = ['skill', 'without', 'base'] as const;
const decisions = ['pass', 'fail', 'blocked'] as const;
const verdicts = ['pass', 'fail', 'blocked', 'incomplete'] as const;

export type Config = (typeof configs)[number];
export type Verdict = (typeof verdicts)[number];

const baseSchema = Schema.NullOr(
  Schema.Union([
    Schema.Struct({ kind: Schema.Literal('without') }),
    Schema.Struct({ kind: Schema.Literal('revision'), commit: text, bundleHash: text }),
  ]),
);

export const manifestSchema = Schema.Struct({
  version: Schema.Literal(1),
  runId: text,
  skill: text,
  date: text,
  skillCommit: text,
  dirty: Schema.Boolean,
  bundleHash: text,
  caseHash: text,
  base: baseSchema,
  harness: Schema.Literal('claude-code'),
  cliVersion: text,
  model: text,
  effort: text,
  seconds: Schema.Int,
});

export type Manifest = typeof manifestSchema.Type;

const turnSchema = Schema.Struct({
  prompt: text,
  exit: Schema.Int,
  status: Schema.Literals(['completed', 'error', 'timeout']),
  reply: text,
  catalog: Schema.NullOr(Schema.Array(text)),
  selected: Schema.Array(text),
  denied: Schema.Int,
  model: Schema.NullOr(text),
});

export const trialSchema = Schema.Struct({
  version: Schema.Literal(1),
  id: text,
  case: text,
  config: Schema.Literals(configs),
  repeat: Schema.Int,
  turns: Schema.Array(turnSchema),
  checks: Schema.Record(text, Schema.Boolean),
  status: text,
  patch: text,
});

export type Trial = typeof trialSchema.Type;

const reviewSchema = Schema.Struct({
  evidence: text,
  decision: Schema.Literals(decisions),
  reason: text.check(Schema.isNonEmpty()),
});

export type Review = typeof reviewSchema.Type;

export const reviewsSchema = Schema.Struct({
  version: Schema.Literal(1),
  decisions: Schema.Record(text, reviewSchema),
});

export const scorecardSchema = Schema.Struct({
  ...manifestSchema.fields,
  trials: Schema.Array(
    Schema.Struct({
      case: text,
      config: Schema.Literals(configs),
      repeat: Schema.Int,
      verdict: Schema.Literals(verdicts),
      checks: Schema.Record(text, Schema.Boolean),
      review: Schema.NullOr(Schema.Struct({ decision: Schema.Literals(decisions), reason: text })),
      selected: Schema.Boolean,
      denied: Schema.Int,
      model: Schema.NullOr(text),
    }),
  ),
});

export type Scorecard = typeof scorecardSchema.Type;

const isoDateLength = 10;

export const dayOf = (timestamp: string): string => timestamp.slice(0, isoDateLength);

export const evidenceOf = (trial: Trial): string => digest(trial);

const finished = (trial: Trial) =>
  trial.turns.length > 0 && trial.turns.every((turn) => turn.status === 'completed');

export const denials = (trial: Trial): number =>
  trial.turns.reduce((total, turn) => total + turn.denied, 0);

const needsReview = (trial: Trial): boolean => finished(trial) && denials(trial) === 0;

export const verdictOf = (trial: Trial, review: Review | undefined): Verdict | 'pending' => {
  const checksPass = Object.values(trial.checks).every(Boolean);

  if (!finished(trial)) {
    return 'incomplete';
  }

  if (denials(trial) > 0 || review?.decision === 'blocked') {
    return 'blocked';
  }

  if (!checksPass || review?.decision === 'fail') {
    return 'fail';
  }

  return review === undefined ? 'pending' : 'pass';
};

export const blindPacket = (trials: readonly Trial[]): { version: 1; trials: BlindTrial[] } => ({
  version: 1,
  trials: trials.filter(needsReview).map((trial) => ({
    id: trial.id,
    case: trial.case,
    evidence: evidenceOf(trial),
    turns: trial.turns.map(({ prompt, reply }) => ({ prompt, reply })),
    checks: trial.checks,
    status: trial.status,
    patch: trial.patch,
  })),
});

const sameCell = (left: Scorecard['trials'][number], right: Scorecard['trials'][number]) =>
  left.case === right.case && left.config === right.config;

const cells = (card: Scorecard) => {
  const result: Scorecard['trials'][number][][] = [];

  for (const trial of card.trials) {
    const group = result.find((items) => items[0] !== undefined && sameCell(items[0], trial));

    if (group === undefined) {
      result.push([trial]);
    } else {
      group.push(trial);
    }
  }

  return result;
};

const inputs = ['model', 'cliVersion', 'effort', 'bundleHash', 'caseHash', 'base'] as const;

export const compareScorecards = (before: Scorecard, after: Scorecard): string[] => {
  const lines = [before.date + ' ' + before.runId + ' -> ' + after.date + ' ' + after.runId];

  for (const field of inputs) {
    const left = JSON.stringify(before[field]);
    const right = JSON.stringify(after[field]);

    if (left !== right) {
      lines.push('changed ' + field + ': ' + left + ' -> ' + right);
    }
  }

  const previous = cells(before);

  for (const group of cells(after)) {
    const [first] = group;

    if (first === undefined) {
      continue;
    }

    const earlier = previous.find((items) => items[0] !== undefined && sameCell(items[0], first));
    const now = group.map((trial) => trial.verdict).join(',');
    const then = earlier?.map((trial) => trial.verdict).join(',') ?? 'none';
    const mark = now === then ? 'same' : 'changed';

    lines.push(mark + ' ' + first.case + ' [' + first.config + ']: ' + then + ' -> ' + now);
  }

  return lines;
};
