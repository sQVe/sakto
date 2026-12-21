import { Console, Effect, FileSystem, Option, Schema, Struct } from 'effect';

import { InvalidRun, frozenCases, frozenJourney, frozenSuite } from './run.ts';
import {
  blindPacket,
  cellKey,
  compareScorecards,
  denials,
  evidenceOf,
  dayOf,
  gradingRevision,
  manifestSchema,
  reviewsSchema,
  scorecardFormat,
  scorecardSchema,
  trialFormat,
  trialSchema,
  verdictOf,
} from './scorecard.ts';
import type { Manifest, Scorecard, Trial } from './scorecard.ts';
import { skillPattern } from './suite.ts';
import { caseHash } from './version.ts';

const strict = { onExcessProperty: 'error' } as const;

const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(manifestSchema), strict);
const decodeTrialRecord = Schema.decodeEffect(Schema.fromJsonString(trialSchema), strict);

const decodeVersion = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ version: Schema.Int })),
);

const decodeReviews = Schema.decodeEffect(Schema.fromJsonString(reviewsSchema), strict);
const pair = 2;

const decodeCases = Schema.decodeEffect(Schema.fromJsonString(Schema.Array(Schema.Unknown)));
const decodeScorecard = Schema.decodeEffect(Schema.fromJsonString(scorecardSchema), strict);

export const resultsRoot = 'verification/evals/results';

const resultsPath = (skill: string): string => resultsRoot + '/' + skill;

const decodeTrial = Effect.fn('decodeTrial')(function* (source: string, text: string) {
  const version = decodeVersion(text).pipe(
    Option.map((record) => record.version),
    Option.getOrElse(() => trialFormat),
  );

  if (version < trialFormat) {
    return yield* new InvalidRun({
      message: source + ' uses retired trial format ' + String(version) + '. Run the cases again.',
    });
  }

  if (version > trialFormat) {
    return yield* new InvalidRun({
      message: source + ' uses a newer trial format. Update sakto to score it.',
    });
  }

  return yield* decodeTrialRecord(text);
});

const readTrials = Effect.fn('readTrials')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const ids = yield* files.readDirectory(directory + '/trials');
  const trials: Trial[] = [];

  for (const id of ids.toSorted()) {
    const source = directory + '/trials/' + id + '/trial.json';

    if (yield* files.exists(source)) {
      trials.push(yield* decodeTrial(source, yield* files.readFileString(source)));
    }
  }

  return trials;
});

const matchPlan = (manifest: Manifest, trials: readonly Trial[]): string | undefined => {
  const planned = manifest.plan.map(cellKey);
  const found = trials.map(cellKey);
  const missing = planned.filter((key) => !found.includes(key));

  const unplanned = (key: string, index: number) =>
    !planned.includes(key) || found.indexOf(key) !== index;

  const extra = found.filter(unplanned);
  const foreign = trials.filter((trial) => trial.runId !== manifest.runId).map((trial) => trial.id);

  if (foreign.length > 0) {
    return 'Trials from another run: ' + foreign.join(', ') + '.';
  }

  if (missing.length > 0) {
    return 'The run is unfinished. Missing trials: ' + missing.join(', ') + '.';
  }

  return extra.length > 0 ? 'Unplanned or repeated trials: ' + extra.join(', ') + '.' : undefined;
};

const readRun = Effect.fn('readRun')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const manifest = yield* decodeManifest(yield* files.readFileString(directory + '/manifest.json'));

  if (manifest.grading !== gradingRevision) {
    return yield* new InvalidRun({
      message:
        'The run used grading revision ' +
        String(manifest.grading) +
        ', but scoring is at ' +
        String(gradingRevision) +
        '. Run the cases again.',
    });
  }

  if (!(yield* files.exists(directory + '/' + frozenCases))) {
    return yield* new InvalidRun({
      message: 'The run predates ' + frozenCases + ', so its cases cannot be checked. Run again.',
    });
  }

  const journey = yield* files.readFileString(directory + '/' + frozenJourney);
  const source = yield* files.readFileString(directory + '/' + frozenSuite);
  const cases = yield* decodeCases(yield* files.readFileString(directory + '/' + frozenCases));
  const trials = yield* readTrials(directory);
  const problem = matchPlan(manifest, trials);

  if (caseHash(journey, source, cases) !== manifest.caseHash) {
    return yield* new InvalidRun({ message: 'The saved cases do not match the manifest.' });
  }

  if (problem !== undefined) {
    return yield* new InvalidRun({ message: problem });
  }

  return { manifest, journey, trials };
});

export const score = Effect.fn('score')(function* (root: string, directory: string) {
  const files = yield* FileSystem.FileSystem;
  const { manifest, journey, trials } = yield* readRun(directory);
  const reviewFile = directory + '/reviews.json';

  if (!(yield* files.exists(reviewFile))) {
    const blind = directory + '/blind.json';

    yield* files.writeFileString(blind, JSON.stringify(blindPacket(journey, trials), null, 2));

    return yield* Console.log(
      'Wrote ' + blind + '. Give it to a reviewer without the manifest, then save reviews.json.',
    );
  }

  const reviews = yield* decodeReviews(yield* files.readFileString(reviewFile));
  const entries: Scorecard['trials'][number][] = [];

  for (const trial of trials) {
    const review = reviews.decisions[trial.id];

    if (review !== undefined && review.evidence !== evidenceOf(trial)) {
      return yield* new InvalidRun({
        message: 'Review of ' + trial.id + ' covers other evidence.',
      });
    }

    const verdict = verdictOf(trial, review);

    const decision =
      review === undefined ? null : { decision: review.decision, reason: review.reason };

    if (verdict === 'pending') {
      return yield* new InvalidRun({ message: 'Trial ' + trial.id + ' awaits review.' });
    }

    const failed = Object.keys(trial.checks).filter((name) => trial.checks[name] !== true);

    entries.push({
      case: trial.case,
      config: trial.config,
      repeat: trial.repeat,
      verdict,
      failed,
      review: decision,
      selected: trial.turns.some((turn) => turn.selected.includes(manifest.skill)),
      denied: denials(trial),
    });
  }

  const scorecard: Scorecard = {
    ...Struct.omit(manifest, ['plan']),
    version: scorecardFormat,
    trials: entries,
  };

  const folder = root + '/' + resultsPath(manifest.skill);
  const target = folder + '/' + dayOf(manifest.date) + '-' + manifest.runId + '.json';

  if (yield* files.exists(target)) {
    return yield* new InvalidRun({ message: target + ' already exists.' });
  }

  yield* files.makeDirectory(folder, { recursive: true });
  yield* files.writeFileString(target, JSON.stringify(scorecard, null, 2) + '\n');

  return yield* Console.log('Wrote ' + target + '. Commit it with the skill change.');
});

export const readScorecards = Effect.fn('readScorecards')(function* (root: string, skill: string) {
  const files = yield* FileSystem.FileSystem;
  const folder = root + '/' + resultsPath(skill);

  if (!(yield* files.exists(folder))) {
    return [];
  }

  const cards: Scorecard[] = [];

  for (const name of (yield* files.readDirectory(folder)).toSorted()) {
    const text = yield* files.readFileString(folder + '/' + name);
    const version = Option.getOrUndefined(Option.map(decodeVersion(text), (card) => card.version));

    if (version !== undefined && version !== scorecardFormat) {
      const fix = version < scorecardFormat ? 'Run the skill again.' : 'Update sakto to read it.';

      yield* Console.log('Skipping ' + name + ': scorecard format ' + String(version) + '. ' + fix);
    } else {
      cards.push(yield* decodeScorecard(text));
    }
  }

  return cards;
});

// Compares the newest scorecard with the one before it, or with the stated baseline run.
export const compare = Effect.fn('compare')(function* (
  root: string,
  skill: string,
  baseline?: string,
) {
  if (!skillPattern.test(skill)) {
    return yield* new InvalidRun({ message: 'No skill named ' + skill + '.' });
  }

  const cards = (yield* readScorecards(root, skill)).toSorted((left, right) =>
    left.date.localeCompare(right.date),
  );

  const [previous, after] = cards.slice(-pair);

  const before = baseline === undefined ? previous : cards.find((card) => card.runId === baseline);

  if (baseline !== undefined && before === undefined) {
    return yield* new InvalidRun({
      message: skill + ' has no scorecard for run ' + baseline + '.',
    });
  }

  if (before !== undefined && before === after) {
    return yield* new InvalidRun({
      message: 'Run ' + before.runId + ' is the newest. Name an older one.',
    });
  }

  if (before === undefined || after === undefined) {
    return yield* new InvalidRun({ message: skill + ' needs two scorecards to compare.' });
  }

  const report = compareScorecards(before, after).join('\n');

  yield* Console.log(report);

  return report;
});
