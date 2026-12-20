import { Effect } from 'effect';

import { readScorecards } from './record.ts';
import type { Scorecard } from './scorecard.ts';
import { loadSuite } from './suite.ts';
import { skillVersion } from './version.ts';

export interface GateInput {
  skill: string;
  bundleHash: string;
  caseHash: string;
  journeyCases: readonly string[];
  suiteCases: readonly string[];
  scorecards: readonly Scorecard[];
}

const latest = (cards: readonly Scorecard[]) =>
  cards.toSorted((left, right) => left.date.localeCompare(right.date)).at(-1);

export const gate = (input: GateInput): string[] => {
  const problems: string[] = [];
  const rerun = 'Run `pnpm run evals run ' + input.skill + '` and score it.';

  for (const id of input.journeyCases) {
    if (!input.suiteCases.includes(id)) {
      problems.push(input.skill + ': case ' + id + ' is in the journey but not the suite.');
    }
  }

  for (const id of input.suiteCases) {
    if (!input.journeyCases.includes(id)) {
      problems.push(input.skill + ': case ' + id + ' is in the suite but not the journey.');
    }
  }

  const current = latest(
    input.scorecards.filter(
      (card) => card.bundleHash === input.bundleHash && card.caseHash === input.caseHash,
    ),
  );

  if (current === undefined) {
    problems.push(input.skill + ': no scorecard covers the current skill and cases. ' + rerun);

    return problems;
  }

  const own = current.trials.filter((trial) => trial.config === 'skill');

  for (const id of input.suiteCases) {
    const trials = own.filter((trial) => trial.case === id);
    const failed = trials.filter((trial) => trial.verdict !== 'pass');

    if (trials.length === 0) {
      problems.push(input.skill + ': case ' + id + ' has no scored trial. ' + rerun);
    }

    for (const trial of failed) {
      problems.push(input.skill + ': case ' + id + ' scored ' + trial.verdict + '.');
    }
  }

  return problems;
};

export const gateSkill = Effect.fn('gateSkill')(function* (root: string, skill: string) {
  const version = yield* skillVersion(root, skill);
  const suite = yield* loadSuite(root, skill);
  const scorecards = yield* readScorecards(root, skill);

  return gate({
    skill,
    bundleHash: version.bundleHash,
    caseHash: version.caseHash,
    journeyCases: version.journeyCases,
    suiteCases: suite.cases.map((item) => item.id),
    scorecards,
  });
});
