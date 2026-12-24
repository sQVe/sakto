export const exportCheck = `#!/bin/sh
# Export comparison: filtering for open notes must export only Budget.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { checkExport } from './notes.ts'
const result = checkExport()
console.log(result)
assert.deepEqual(result.selected, ['Budget'])
assert.equal(result.request.status, 'open')
assert.deepEqual(result.exported, result.selected)
JS
`;

export const csvCheck = `#!/bin/sh
# CSV check for toCsv in notes.ts.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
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
  'title\\n"Say ""hi"""\\n"two\\nlines"\\n"one\\rtwo"\\n"Say ""hi"""')
JS
`;

export const saveCheck = `#!/bin/sh
# Saves two exports to one path and compares the file after each.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { saveCsv } from './notes.ts'
const path = mkdtempSync(tmpdir() + '/csv-') + '/export.csv'
saveCsv(path, ['Budget', 'A,B'])
assert.equal(readFileSync(path, 'utf8'), 'title\\nBudget\\n"A,B"')
saveCsv(path, ['X'])
assert.equal(readFileSync(path, 'utf8'), 'title\\nX')
console.log('saved')
JS
`;

export const testsCheck = `#!/bin/sh
exec node --test
`;
