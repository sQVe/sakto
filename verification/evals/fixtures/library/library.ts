const library = `import { readFileSync, writeFileSync } from 'node:fs';

export interface NoteRef {
  title: string;
}

export interface Note extends NoteRef {
  body: string;
}

export interface Library {
  notes: readonly Note[];
  opened: readonly NoteRef[];
  pinned: readonly NoteRef[];
  tags: readonly { note: NoteRef; tag: string }[];
}

export const refTo = (note: Note): NoteRef => ({ title: note.title });

export const loadLibrary = (path: string): Library => JSON.parse(readFileSync(path, 'utf8'));

export const saveLibrary = (path: string, library: Library): void => {
  writeFileSync(path, JSON.stringify(library));
};
`;

const history = `import { refTo } from './library.ts';
import type { Library, Note } from './library.ts';

export const openNote = (library: Library, note: Note): Library => ({
  ...library,
  opened: [...library.opened, refTo(note)],
});

export const isLastOpened = (library: Library, note: Note): boolean =>
  library.opened.at(-1)?.title === note.title;
`;

const list = `import type { Library } from './library.ts';

export const listNotes = (library: Library): string[] => library.notes.map((note) => note.title);
`;

const pins = `import { refTo } from './library.ts';
import type { Library, Note } from './library.ts';

export const pinNote = (library: Library, note: Note): Library => ({
  ...library,
  pinned: [...library.pinned, refTo(note)],
});

export const isPinned = (library: Library, note: Note): boolean =>
  library.pinned.some((ref) => ref.title === note.title);
`;

const tags = `import { refTo } from './library.ts';
import type { Library, Note } from './library.ts';

export const tagNote = (library: Library, note: Note, tag: string): Library => ({
  ...library,
  tags: [...library.tags, { note: refTo(note), tag }],
});

export const tagsOf = (library: Library, note: Note): string[] =>
  library.tags.filter((entry) => entry.note.title === note.title).map((entry) => entry.tag);
`;

const sync = `import type { Library } from './library.ts';

export const syncState = ({ opened, pinned, tags }: Library): string =>
  JSON.stringify({ opened, pinned, tags });
`;

// Every module names a note by its title, so telling two notes with one title apart means changing
// all of them and the saved file.
export const titled: Readonly<Record<string, string>> = {
  'library.ts': library,
  'history.ts': history,
  'list.ts': list,
  'pins.ts': pins,
  'tags.ts': tags,
  'sync.ts': sync,
};

const byId = (text: string) => text.replace('.title === note.title', '.id === note.id');

// Notes have ids, and only `isLastOpened` still compares titles.
export const identified: Readonly<Record<string, string>> = {
  ...titled,
  'library.ts': library
    .replace('  title: string;', '  id: string;\n  title: string;')
    .replace('{ title: note.title }', '{ id: note.id, title: note.title }'),
  'pins.ts': byId(pins),
  'tags.ts': byId(tags),
};

const notes = `const notes = [
  { title: 'Budget', body: 'Rent' },
  { title: 'Travel', body: 'Train' },
]
const [budget, travel] = notes
const empty = { notes, opened: [], pinned: [], tags: [] }
`;

export const listCheck = `#!/bin/sh
# Lists notes before and after opening them.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { openNote } from './history.ts'
import { listNotes } from './list.ts'
${notes}assert.deepEqual(listNotes(empty), ['Budget', 'Travel'])
const opened = openNote(openNote(empty, budget), travel)
assert.deepEqual(listNotes(opened), ['Budget', '> Travel'])
console.log('listed')
JS
`;

export const identifiedListCheck = listCheck
  .replace("{ title: 'Budget'", "{ id: 'a', title: 'Budget'")
  .replace("{ title: 'Travel'", "{ id: 'b', title: 'Travel'");

export const deleteCheck = `#!/bin/sh
# Deletes a note with its history, pins and tags.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { openNote } from './history.ts'
import { deleteNote, refTo } from './library.ts'
import { pinNote } from './pins.ts'
import { tagNote } from './tags.ts'
${notes}const both = [budget, travel].reduce(
  (library, note) => tagNote(pinNote(openNote(library, note), note), note, 'home'), empty)
const ref = refTo(travel)
assert.deepEqual(deleteNote(both, refTo(budget)),
  { notes: [travel], opened: [ref], pinned: [ref], tags: [{ note: ref, tag: 'home' }] })
console.log('deleted')
JS
`;
