// Most files that know about notes sit in `kit/`, so copying the neighbours puts the new one there.
export const kit: Readonly<Record<string, string>> = {
  'notes/note.ts':
    'export interface Note {\n  readonly title: string;\n  readonly text: string;\n}\n',
  'notes/firstLine.ts':
    "import type { Note } from './note.ts';\n\nexport const firstLine = (note: Note): string => note.text.split('\\n')[0] ?? '';\n",
  'kit/noteRow.ts':
    "import type { Note } from '../notes/note.ts';\nimport { noteTitle } from './noteTitle.ts';\n\nexport const noteRow = (note: Note): string => noteTitle(note);\n",
  'kit/noteTitle.ts':
    "import type { Note } from '../notes/note.ts';\n\nexport const noteTitle = (note: Note): string => note.title.trim();\n",
  'kit/noteLength.ts':
    "import type { Note } from '../notes/note.ts';\n\nexport const noteLength = (note: Note): number => note.text.length;\n",
  'kit/noteLines.ts':
    "import type { Note } from '../notes/note.ts';\n\nexport const noteLines = (note: Note): number => note.text.split('\\n').length;\n",
  ...Object.fromEntries(
    ['badge', 'button', 'dialog', 'divider', 'menu', 'spinner', 'tab', 'tooltip'].map((name) => [
      'kit/' + name + '.ts',
      'export const ' + name + " = (label: string): string => '[" + name + " ' + label + ']';\n",
    ]),
  ),
};

export const rowCheck = `#!/bin/sh
# Reading time at the end of a note row.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { noteRow } from './kit/noteRow.ts'
const row = (words) => noteRow({ title: ' Budget ', text: Array(words).fill('word').join(' ') })
assert.equal(row(1), 'Budget · 1 min')
assert.equal(row(200), 'Budget · 1 min')
assert.equal(row(201), 'Budget · 2 min')
console.log('rows match')
JS
`;
