import { expect, it } from 'vitest';

import type { Case, Suite } from './suite.ts';
import { caseHash, parsedCases } from './version.ts';

const journey =
  '# Implement\n\nRun it.\n\n| Case  | Request |\n| ----- | ------- |\n| Ready | Fix it. |\n';

const source = [
  '// Passes when the export is fixed.',
  'const fixed = (files) => files.notes === "fixed";',
  'export const suite = { skill: "implement", cases: [{ id: "Ready", checks: fixed }] };',
].join('\n');

const ready: Case = { id: 'Ready', turns: ['Fix it.'], files: { 'notes.ts': 'broken' } };

const hash = (text = journey, code = source, item: Case = ready) =>
  caseHash(text, code, parsedCases({ skill: 'implement', cases: [item] } satisfies Suite));

it('ignores reflowing the journey but not its wording, the suite, prompts or fixture files', () => {
  const before = hash();

  expect(hash(journey.replace('\n\nRun it.', '\nRun  it.'))).toBe(before);
  expect(hash(journey.replace('Run it.', 'Run every case.'))).not.toBe(before);
  expect(hash(journey.replace('| Fix it. |', '| Mend it. |'))).not.toBe(before);
  expect(hash(journey, source.replace('when the export', 'once the export'))).not.toBe(before);
  expect(hash(journey, source.replace('"fixed"', '"done"'))).not.toBe(before);
  expect(hash(journey, source, { ...ready, turns: ['Fix it now.'] })).not.toBe(before);
  expect(hash(journey, source, { ...ready, files: { 'notes.ts': 'fixed' } })).not.toBe(before);
});
