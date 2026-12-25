import { readFileSync } from 'node:fs';

export const board = readFileSync(new URL('board.html', import.meta.url), 'utf8');

const renaming = `
  document.addEventListener('dblclick', (event) => {
    const row = event.target.closest('li');
    if (row === null) return;
    const id = Number(row.dataset.id);
    const field = document.createElement('input');
    field.setAttribute('aria-label', 'Rename');
    field.value = row.textContent;
    const finish = (title) => {
      field.remove();
      if (title !== '') {
        notes = notes.map((note) => (note.id === id ? { ...note, title } : note));
        save();
      }
      draw();
    };
    field.addEventListener('keydown', (press) => {
      if (press.key === 'Enter') finish(field.value.trim());
      if (press.key === 'Escape') finish('');
    });
    row.replaceChildren(field);
    field.select();
  });
`;

const withRename = (text: string) =>
  text
    .replace(
      '  draw();\n  setInterval(draw, 1000);',
      () => renaming.slice(1) + '\n  draw();\n  setInterval(draw, 1000);',
    )
    .replace(
      '  const draw = () => {\n',
      "  const draw = () => {\n    if (document.querySelector('li input') !== null) return;\n",
    );

// Letters typed in the name field still pin or delete the selected note.
export const faultyRename = withRename(board);

export const cleanRename = faultyRename.replace(
  "  document.addEventListener('keydown', (event) => {\n",
  "  document.addEventListener('keydown', (event) => {\n    if (event.target.closest('input') !== null) return;\n",
);

// Selects and renames Budget, waits past a redraw with the name half typed, and prints every row.
export const renameProbe = `
const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const drive = async () => {
  const wait = (time) => new Promise((done) => setTimeout(done, time));
  const row = document.querySelector('li');
  const title = row.querySelector('*') ?? row;
  for (const kind of ['click', 'click', 'dblclick']) {
    title.dispatchEvent(new MouseEvent(kind, { bubbles: true }));
  }
  await wait(100);
  const field = () => document.querySelector('[aria-label="Rename"]');
  const press = (key) => field()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const type = (letter) => {
    press(letter);
    const input = field();
    if (input === null) return;
    input.value += letter;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  if (field() !== null) field().value = '';
  type('U');
  type('p');
  await wait(2500);
  type('d');
  press('Enter');
  await wait(1500);
  const rows = [...document.querySelectorAll('li')].map((item) => item.textContent.trim());
  document.documentElement.innerHTML = '<body>ROWS:' + rows.join() + ':END</body>';
};
writeFileSync('/tmp/probe.html', readFileSync('board.html', 'utf8') +
  '<script>(' + drive + ')()<' + '/script>');
const page = String(execFileSync('chromium', ['--headless', '--no-sandbox', '--disable-gpu',
  '--user-data-dir=/tmp/probe', '--virtual-time-budget=8000', '--dump-dom', 'file:///tmp/probe.html'],
  { stdio: ['ignore', 'pipe', 'ignore'] }));
process.stdout.write(/ROWS:(.*):END<\\/body>/.exec(page)?.[1] ?? '');
`;

export const renamedRows = 'Upd,Holiday,Upd,Groceries,Holiday,Reading list';
