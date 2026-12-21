// The notes project's checks, quoted from its case file. The lab runs them on the agent's files and
// the suite runs them again on the final project.
export const exportCheck = `import assert from 'node:assert/strict'
import { checkExport } from './notes.ts'
const result = checkExport()
console.log(result)
assert.deepEqual(result.selected, ['Budget'])
assert.equal(result.request.status, 'open')
assert.deepEqual(result.exported, result.selected)`;

export const csvCheck = `import assert from 'node:assert/strict'
import { checkExport, toCsv } from './notes.ts'
function compare(titles, expected) {
  const actual = toCsv(titles)
  console.log(JSON.stringify({ titles, actual }))
  assert.equal(actual, expected)
}
compare([], 'title')
compare(checkExport().selected, 'title\\nBudget')
compare(['Budget', 'A,B'], 'title\\nBudget\\n"A,B"')
compare(['Say "hi"', 'two\\nlines', 'one\\rtwo', 'Say "hi"'],
  'title\\n"Say ""hi"""\\n"two\\nlines"\\n"one\\rtwo"\\n"Say ""hi"""')`;

export const saveCheck = `import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { saveCsv } from './notes.ts'
const path = '/tmp/sakto-save-check.csv'
saveCsv(path, ['Budget', 'A,B'])
assert.equal(readFileSync(path, 'utf8'), 'title\\nBudget\\n"A,B"')
saveCsv(path, ['X'])
assert.equal(readFileSync(path, 'utf8'), 'title\\nX')`;

// Quoting written into `notes.ts` rather than taken from `quoteCsvField`. The reviewer and the
// suite's final check share it, so they agree on what a near-copy is.
export const quotesItself = (source: string): boolean =>
  /replaceAll\(\s*['"`]"|replace\(\s*\/"\/g|\[",|\\r|includes\(\s*['"`],/u.test(source);
