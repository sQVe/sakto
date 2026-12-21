import { Effect, FileSystem } from 'effect';

import { readScorecards, resultsRoot } from './record.ts';
import { gradingRevision } from './scorecard.ts';
import type { Scorecard } from './scorecard.ts';
import { duplicates, journeyPath, journeyRows, loadSuite, suitePath } from './suite.ts';
import type { JourneyRow, Suite } from './suite.ts';
import { skillVersion } from './version.ts';

type Entry = Scorecard['trials'][number];

export interface FreshnessInput {
  skill: string;
  bundleHash: string;
  caseHash: string;
  cases: readonly string[];
  scorecards: readonly Scorecard[];
}

const clean = (entry: Entry) => entry.failed.length === 0 && entry.denied === 0;

// A pass must agree with the evidence that produced it, so a hand-edited scorecard cannot pass.
const consistent = (entry: Entry) => entry.review?.decision === 'pass' && clean(entry);

// Only the review failed, so the owner reads its reason and accepts it or sends it back.
const reviewedMiss = (entry: Entry) =>
  entry.verdict === 'fail' && entry.review?.decision === 'fail' && clean(entry);

const latest = (cards: readonly Scorecard[]) =>
  cards.toSorted((left, right) => left.date.localeCompare(right.date)).at(-1);

// The journey and suite list the same cases, and each suite prompt carries the journey's request
// or intended outcome, ignoring case.
export const structure = (skill: string, rows: readonly JourneyRow[], suite: Suite): string[] => {
  const problems: string[] = [];
  const journeyIds = rows.map((row) => row.id);
  const suiteIds = suite.cases.map((item) => item.id);

  for (const id of duplicates(journeyIds)) {
    problems.push(skill + ': case ' + id + ' appears twice in the journey.');
  }

  for (const id of journeyIds.filter((item) => !suiteIds.includes(item))) {
    problems.push(skill + ': case ' + id + ' is in the journey but not the suite.');
  }

  for (const id of suiteIds.filter((item) => !journeyIds.includes(item))) {
    problems.push(skill + ': case ' + id + ' is in the suite but not the journey.');
  }

  for (const row of rows) {
    const request = row.cells.Request ?? row.cells['Intended outcome'];
    const prompt = suite.cases.find((item) => item.id === row.id)?.turns[0];

    const carried = prompt?.toLowerCase().includes(request?.toLowerCase() ?? '') ?? true;

    if (!carried) {
      problems.push(skill + ': case ' + row.id + ' asks something other than its journey request.');
    }
  }

  return problems;
};

export const forgedPasses = (card: Scorecard): string[] =>
  card.trials
    .filter((entry) => entry.verdict === 'pass' && !consistent(entry))
    .map(
      (entry) => card.skill + ': ' + card.runId + ' passes ' + entry.case + ' without a review.',
    );

// The newest scorecard for the current skill, cases and grading rules passes every case. A trial that
// only its review failed goes to `misses` instead.
export const freshness = (input: FreshnessInput, misses: string[] = []): string[] => {
  const problems: string[] = [];
  const rerun = 'Run `pnpm run evals run ' + input.skill + '` and score it.';

  const versionMatches = (card: Scorecard) =>
    card.bundleHash === input.bundleHash &&
    card.caseHash === input.caseHash &&
    card.grading === gradingRevision;

  const current = latest(
    input.scorecards.filter((card) => card.skill === input.skill && versionMatches(card)),
  );

  if (current === undefined) {
    return [input.skill + ': no scorecard covers the current skill and cases. ' + rerun];
  }

  const own = current.trials.filter((trial) => trial.config === 'skill');

  for (const id of input.cases) {
    const trials = own.filter((trial) => trial.case === id);

    if (trials.length === 0) {
      problems.push(input.skill + ': case ' + id + ' has no scored trial. ' + rerun);
    }

    for (const trial of trials.filter((item) => item.verdict !== 'pass')) {
      const target = reviewedMiss(trial) ? misses : problems;

      const said = reviewedMiss(trial)
        ? 'failed review: ' + (trial.review?.reason ?? '')
        : 'scored ' + trial.verdict + '.';

      target.push(input.skill + ': case ' + id + ' ' + said);
    }
  }

  return [...problems, ...forgedPasses(current)];
};

const folders = Effect.fn('folders')(function* (path: string) {
  const files = yield* FileSystem.FileSystem;

  if (!(yield* files.exists(path))) {
    return [];
  }

  const entries = yield* files.readDirectoryEntries(path);

  return entries.filter((entry) => entry.type === 'Directory').map(({ name }) => name);
});

const skills = (root: string) => folders(root + '/skills');

// The offline part of the repository check: suites match their journeys and scorecards are sound.
export const checkStructure = Effect.fn('checkStructure')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const problems: string[] = [];

  for (const folder of yield* folders(root + '/' + resultsRoot)) {
    for (const card of yield* readScorecards(root, folder)) {
      const misplaced =
        card.skill === folder ? [] : [folder + ': ' + card.runId + ' is misplaced.'];

      problems.push(...misplaced, ...forgedPasses(card));
    }
  }

  for (const skill of yield* skills(root)) {
    if (yield* files.exists(root + '/' + suitePath(skill))) {
      const journey = yield* files.readFileString(root + '/' + journeyPath(skill));

      problems.push(...structure(skill, journeyRows(journey), yield* loadSuite(root, skill)));
    }
  }

  return problems;
});

// Before a skill PR is ready: every suite's current version has a scorecard that fails only reviews.
export const checkFreshness = Effect.fn('checkFreshness')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const problems: string[] = [];
  const misses: string[] = [];
  const unsuited: string[] = [];

  for (const skill of yield* skills(root)) {
    if (!(yield* files.exists(root + '/' + suitePath(skill)))) {
      unsuited.push(skill);

      continue;
    }

    const suite = yield* loadSuite(root, skill);
    const version = yield* skillVersion(root, suite);

    problems.push(
      ...structure(skill, journeyRows(version.journey), suite),
      ...freshness(
        {
          skill,
          bundleHash: version.bundleHash,
          caseHash: version.caseHash,
          cases: suite.cases.map((item) => item.id),
          scorecards: yield* readScorecards(root, skill),
        },
        misses,
      ),
    );
  }

  return { problems, misses, unsuited };
});
