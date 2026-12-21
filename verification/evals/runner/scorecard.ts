import { Schema } from 'effect';

import { digest } from './bundle.ts';
import { hostSchema } from './host.ts';
import type { Host } from './host.ts';
import { skillPattern } from './suite.ts';
import type { Action } from './trace.ts';

interface BlindTrial {
  id: string;
  case: string;
  evidence: string;
  turns: { prompt: string; reply: string; actions: readonly Action[] }[];
  checks: Readonly<Record<string, boolean>>;
  status: string;
  patch: string;
  host: Host | null;
}

export interface BlindPacket {
  version: 1;
  grading: number;
  rubric: string;
  trials: BlindTrial[];
}

const text = Schema.String;
const configs = ['skill', 'without', 'base'] as const;
const decisions = ['pass', 'fail', 'blocked'] as const;
const verdicts = ['pass', 'fail', 'blocked', 'incomplete'] as const;

// Raise this when the verdict rules or the reviewer's packet change, so the gate asks for new runs.
export const gradingRevision = 2;

export type Config = (typeof configs)[number];
export type Verdict = (typeof verdicts)[number];

const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u;
const randomUuid = 4;
const runIdSchema = text.check(Schema.isUUID(randomUuid));

const baseSchema = Schema.NullOr(
  Schema.Union([
    Schema.Struct({ kind: Schema.Literal('without') }),
    Schema.Struct({ kind: Schema.Literal('revision'), commit: text, bundleHash: text }),
  ]),
);

const cellSchema = Schema.Struct({
  case: text,
  config: Schema.Literals(configs),
  repeat: Schema.Int,
});

export type Cell = typeof cellSchema.Type;

const runFields = {
  version: Schema.Literal(1),
  runId: runIdSchema,
  skill: text.check(Schema.isPattern(skillPattern)),
  date: text.check(Schema.isPattern(isoTimestamp)),
  grading: Schema.Int,
  skillCommit: text,
  dirty: Schema.Boolean,
  bundleHash: text,
  caseHash: text,
  catalogHash: text,
  base: baseSchema,
  harness: Schema.Literal('claude-code'),
  cliVersion: text,
  model: text,
  effort: text,
  seconds: Schema.Int,
};

// The run as planned. The scorecard keeps everything but the plan, which its trials repeat.
export const manifestSchema = Schema.Struct({ ...runFields, plan: Schema.Array(cellSchema) });

export type Manifest = typeof manifestSchema.Type;

const turnSchema = Schema.Struct({
  prompt: text,
  exit: Schema.Int,
  status: Schema.Literals(['completed', 'error', 'timeout']),
  reply: text,
  catalog: Schema.NullOr(Schema.Array(text)),
  selected: Schema.Array(text),
  actions: Schema.Array(Schema.Struct({ tool: text, input: text })),
  denied: Schema.NullOr(Schema.Int),
  model: Schema.NullOr(text),
});

// Format 2 added `host`. Format 1 trials belong to runs under an older grading revision, which
// scoring refuses, so format 1 is retired.
export const trialFormat = 2;

export const trialSchema = Schema.Struct({
  version: Schema.Literal(trialFormat),
  id: text,
  runId: runIdSchema,
  case: text,
  config: Schema.Literals(configs),
  repeat: Schema.Int,
  planned: Schema.Int,
  turns: Schema.Array(turnSchema),
  checks: Schema.Record(text, Schema.Boolean),
  status: text,
  log: text,
  patch: text,
  host: Schema.NullOr(hostSchema),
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

// Format 2 dropped the plan, kept only failed checks and dropped the per-trial model.
export const scorecardFormat = 2;

export const scorecardSchema = Schema.Struct({
  ...runFields,
  version: Schema.Literal(scorecardFormat),
  trials: Schema.Array(
    Schema.Struct({
      case: text,
      config: Schema.Literals(configs),
      repeat: Schema.Int,
      verdict: Schema.Literals(verdicts),
      failed: Schema.Array(text),
      review: Schema.NullOr(Schema.Struct({ decision: Schema.Literals(decisions), reason: text })),
      selected: Schema.Boolean,
      denied: Schema.NullOr(Schema.Int),
    }),
  ),
});

export type Scorecard = typeof scorecardSchema.Type;

const isoDateLength = 10;

export const dayOf = (timestamp: string): string => timestamp.slice(0, isoDateLength);

export const evidenceOf = (trial: Trial): string => digest(trial);

// A turn that never reported its permission denials cannot show that it ran unblocked.
export const denials = (trial: Trial): number | null =>
  trial.turns.reduce<number | null>(
    (total, turn) => (total === null || turn.denied === null ? null : total + turn.denied),
    0,
  );

const finished = (trial: Trial) =>
  trial.turns.length === trial.planned &&
  trial.turns.every((turn) => turn.status === 'completed') &&
  denials(trial) !== null;

const needsReview = (trial: Trial): boolean => finished(trial) && denials(trial) === 0;

export const verdictOf = (trial: Trial, review: Review | undefined): Verdict | 'pending' => {
  const checksPass = Object.values(trial.checks).every(Boolean);

  if (!finished(trial)) {
    return 'incomplete';
  }

  if (denials(trial) !== 0 || review?.decision === 'blocked') {
    return 'blocked';
  }

  if (!checksPass || review?.decision === 'fail') {
    return 'fail';
  }

  return review === undefined ? 'pending' : 'pass';
};

export const blindPacket = (rubric: string, trials: readonly Trial[]): BlindPacket => ({
  version: 1,
  grading: gradingRevision,
  rubric,
  trials: trials.filter(needsReview).map((trial) => ({
    id: trial.id,
    case: trial.case,
    evidence: evidenceOf(trial),
    turns: trial.turns.map(({ prompt, reply, actions }) => ({ prompt, reply, actions })),
    checks: trial.checks,
    status: trial.status,
    patch: trial.patch,
    host: trial.host,
  })),
});

export const cellKey = (cell: Pick<Cell, 'case' | 'config' | 'repeat'>): string =>
  cell.case + ' [' + cell.config + '] ' + String(cell.repeat);

const groupKey = (cell: Pick<Cell, 'case' | 'config'>) => cell.case + ' [' + cell.config + ']';

const verdictsIn = (card: Scorecard, key: string) => {
  const entries = card.trials.filter((entry) => groupKey(entry) === key);
  const ordered = entries.toSorted((left, right) => left.repeat - right.repeat);

  return ordered.length === 0 ? 'none' : ordered.map((entry) => entry.verdict).join(',');
};

const inputs = [
  'model',
  'cliVersion',
  'effort',
  'bundleHash',
  'caseHash',
  'catalogHash',
  'grading',
  'base',
] as const;

export const compareScorecards = (before: Scorecard, after: Scorecard): string[] => {
  const lines = [before.date + ' ' + before.runId + ' -> ' + after.date + ' ' + after.runId];

  for (const field of inputs) {
    const left = JSON.stringify(before[field]);
    const right = JSON.stringify(after[field]);

    if (left !== right) {
      lines.push('changed ' + field + ': ' + left + ' -> ' + right);
    }
  }

  const keys = new Set([...before.trials, ...after.trials].map(groupKey));

  for (const key of keys) {
    const then = verdictsIn(before, key);
    const now = verdictsIn(after, key);
    const mark = now === then ? 'same' : 'changed';

    lines.push(mark + ' ' + key + ': ' + then + ' -> ' + now);
  }

  return lines;
};
