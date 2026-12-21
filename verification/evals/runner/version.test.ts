import { expect, it } from 'vitest';

import { digest } from './bundle.ts';
import type { Case, Suite } from './suite.ts';
import { caseIdentity } from './version.ts';

const journey =
  '# Implement\n\nRun it.\n\n| Case  | Request |\n| ----- | ------- |\n| Ready | Fix it. |\n';

const suite: Suite = {
  skill: 'implement',
  cases: [{ id: 'Ready', turns: ['Fix it.'], files: { 'notes.ts': 'broken' } }],
};

const hash = (text: string, cases: Suite = suite) => digest(caseIdentity(text, cases));

it('ignores journey prose but not case rows, prompts, fixture files or checks', () => {
  const before = hash(journey);
  const [ready] = suite.cases;

  const changed = (change: Partial<Case>): Suite => ({
    ...suite,
    cases: [{ ...ready, ...change }],
  });

  expect(hash(journey.replace('Run it.', 'Run every case.'))).toBe(before);
  expect(hash(journey.replace('| Fix it. |', '| Mend it. |'))).not.toBe(before);
  expect(hash(journey, changed({ turns: ['Fix it now.'] }))).not.toBe(before);
  expect(hash(journey, changed({ files: { 'notes.ts': 'fixed' } }))).not.toBe(before);
  expect(hash(journey, changed({ checks: () => ({ fixed: true }) }))).not.toBe(before);
});
