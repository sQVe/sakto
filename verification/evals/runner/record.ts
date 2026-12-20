import { Console, Effect, FileSystem, Schema } from 'effect';

import { InvalidRun } from './run.ts';
import {
  blindPacket,
  compareScorecards,
  denials,
  evidenceOf,
  dayOf,
  manifestSchema,
  reviewsSchema,
  scorecardSchema,
  trialSchema,
  verdictOf,
} from './scorecard.ts';
import type { Scorecard, Trial } from './scorecard.ts';

const strict = { onExcessProperty: 'error' } as const;

const comparedRuns = 2;

const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(manifestSchema), strict);
const decodeTrial = Schema.decodeEffect(Schema.fromJsonString(trialSchema), strict);
const decodeReviews = Schema.decodeEffect(Schema.fromJsonString(reviewsSchema), strict);
const decodeScorecard = Schema.decodeEffect(Schema.fromJsonString(scorecardSchema), strict);

const resultsPath = (skill: string): string => 'verification/evals/results/' + skill;

const readTrials = Effect.fn('readTrials')(function* (directory: string) {
  const files = yield* FileSystem.FileSystem;
  const ids = yield* files.readDirectory(directory + '/trials');
  const trials: Trial[] = [];

  for (const id of ids.toSorted()) {
    const source = directory + '/trials/' + id + '/trial.json';

    if (yield* files.exists(source)) {
      trials.push(yield* decodeTrial(yield* files.readFileString(source)));
    }
  }

  return trials;
});

export const score = Effect.fn('score')(function* (root: string, directory: string) {
  const files = yield* FileSystem.FileSystem;
  const manifest = yield* decodeManifest(yield* files.readFileString(directory + '/manifest.json'));
  const trials = yield* readTrials(directory);
  const reviewFile = directory + '/reviews.json';

  if (!(yield* files.exists(reviewFile))) {
    const blind = directory + '/blind.json';

    yield* files.writeFileString(blind, JSON.stringify(blindPacket(trials), null, 2));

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

    entries.push({
      case: trial.case,
      config: trial.config,
      repeat: trial.repeat,
      verdict,
      checks: trial.checks,
      review: decision,
      selected: trial.turns.some((turn) => turn.selected.includes(manifest.skill)),
      denied: denials(trial),
      model: trial.turns.find((turn) => turn.model !== null)?.model ?? null,
    });
  }

  const scorecard: Scorecard = { ...manifest, trials: entries };
  const folder = root + '/' + resultsPath(manifest.skill);
  const target = folder + '/' + dayOf(manifest.date) + '-' + manifest.runId + '.json';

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
    cards.push(yield* decodeScorecard(yield* files.readFileString(folder + '/' + name)));
  }

  return cards;
});

export const compare = Effect.fn('compare')(function* (root: string, skill: string) {
  const cards = (yield* readScorecards(root, skill)).toSorted((left, right) =>
    left.date.localeCompare(right.date),
  );

  const [before, after] = cards.slice(-comparedRuns);

  if (before === undefined || after === undefined) {
    return yield* new InvalidRun({ message: skill + ' needs two scorecards to compare.' });
  }

  const report = compareScorecards(before, after).join('\n');

  return yield* Console.log(report);
});
