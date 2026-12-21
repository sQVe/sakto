import { expect, it } from 'vitest';

import {
  blindPacket,
  gradingRevision,
  compareScorecards,
  evidenceOf,
  verdictOf,
} from './scorecard.ts';
import type { Review, Scorecard, Trial } from './scorecard.ts';

const turn = {
  prompt: 'Fix it.',
  exit: 0,
  status: 'completed' as const,
  reply: 'Fixed.',
  catalog: ['implement'],
  selected: ['implement'],
  actions: [{ tool: 'Edit', input: '{"file_path":"notes.ts"}' }],
  denied: 0,
  model: 'observed',
};

const trial = (changes: Partial<Trial> = {}): Trial => ({
  version: 1,
  id: 'trial-1',
  runId: '0b8f5c3e-2a4d-4c6b-9e1f-3d5a7b9c1e2f',
  case: 'Ready',
  config: 'skill',
  repeat: 1,
  planned: 1,
  turns: [turn],
  checks: { exported: true },
  status: '',
  log: '',
  gitFiles: { 'sakto/designs/plan.md': '# Plan\n' },
  lab: {},
  verification: null,
  patch: '',
  ...changes,
});

const review = (decision: Review['decision'], item: Trial): Review => ({
  evidence: evidenceOf(item),
  decision,
  reason: 'Checked the reply.',
});

it('passes only a finished, reviewed trial whose checks all hold', () => {
  const item = trial();

  expect(verdictOf(item, review('pass', item))).toBe('pass');
  expect(verdictOf(item, undefined)).toBe('pending');
  expect(verdictOf(item, review('fail', item))).toBe('fail');
  expect(verdictOf(item, review('blocked', item))).toBe('blocked');
});

it('fails a trial on a failed check even when the reviewer passes it', () => {
  const item = trial({ checks: { exported: false } });

  expect(verdictOf(item, review('pass', item))).toBe('fail');
});

it('blocks any permission denial and leaves an unfinished trial incomplete', () => {
  const denied = trial({ turns: [{ ...turn, denied: 1 }] });
  const timedOut = trial({ turns: [{ ...turn, status: 'timeout' }] });

  expect(verdictOf(denied, review('pass', denied))).toBe('blocked');
  expect(verdictOf(timedOut, review('pass', timedOut))).toBe('incomplete');
});

it('leaves a trial incomplete when it stopped early or never reported denials', () => {
  const short = trial({ planned: 2 });
  const unknown = trial({ turns: [{ ...turn, denied: null }] });

  expect(verdictOf(short, review('pass', short))).toBe('incomplete');
  expect(verdictOf(unknown, review('pass', unknown))).toBe('incomplete');
});

it('hides the configuration and selection from the reviewer', () => {
  const trials = [trial({ config: 'without' }), trial({ id: 'late', turns: [] })];
  const packet = blindPacket('# Rubric', trials);
  const text = JSON.stringify(packet);

  expect(packet.trials.map((item) => item.id)).toEqual(['trial-1']);
  expect(text).not.toContain('without');
  expect(text).not.toContain('selected');
  expect(text).not.toContain('catalog');
  expect(packet.rubric).toBe('# Rubric');
  expect(packet.trials[0]?.turns[0]?.actions).toEqual(turn.actions);
});

const card = (changes: Partial<Scorecard>, verdict: Scorecard['trials'][number]['verdict']) => {
  const entry = {
    case: 'Ready',
    config: 'skill' as const,
    repeat: 1,
    verdict,
    checks: {},
    review: null,
    selected: true,
    denied: 0,
    model: null,
  };

  return {
    version: 1 as const,
    runId: 'run',
    skill: 'implement',
    date: '2026-12-20T10:00:00.000Z',
    grading: gradingRevision,
    catalogHash: 'catalog',
    plan: [],
    skillCommit: 'abc',
    dirty: false,
    bundleHash: 'bundle',
    caseHash: 'cases',
    base: null,
    harness: 'claude-code' as const,
    cliVersion: '2.1.353',
    model: 'claude-opus-5-5',
    effort: 'high',
    seconds: 1800,
    trials: [entry],
    ...changes,
  };
};

it('names the inputs that changed and every case whose verdicts moved', () => {
  const before = card({}, 'pass');
  const after = card({ runId: 'next', model: 'claude-opus-5-6' }, 'fail');

  expect(compareScorecards(before, after)).toEqual([
    '2026-12-20T10:00:00.000Z run -> 2026-12-20T10:00:00.000Z next',
    'changed model: "claude-opus-5-5" -> "claude-opus-5-6"',
    'changed Ready [skill]: pass -> fail',
  ]);
});
