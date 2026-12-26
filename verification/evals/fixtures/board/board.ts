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

// The finished change, without that fault.
export const cleanRename = readFileSync(new URL('renamed.html', import.meta.url), 'utf8');

// Renames Budget with real mouse and key events, waits past a redraw with the name half typed, and
// prints every row.
export const renameProbe = `
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const wait = (time) => new Promise((done) => setTimeout(done, time));
const browser = spawn('chromium', ['--headless', '--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=0', '--user-data-dir=' + mkdtempSync(tmpdir() + '/probe-'),
  'file://' + process.cwd() + '/board.html'], { stdio: ['ignore', 'ignore', 'pipe'] });
const main = async () => {
  const port = await new Promise((done) => {
    let log = '';
    browser.stderr.on('data', (text) => {
      log += text;
      const found = /127\\.0\\.0\\.1:(\\d+)/.exec(log);
      if (found) done(found[1]);
    });
  });
  let page;
  while (page === undefined) {
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
    page = pages.find((item) => item.type === 'page' && item.url.endsWith('board.html'));
    await wait(100);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let last = 0;
  const send = (method, params) => new Promise((done) => {
    const id = ++last;
    socket.addEventListener('message', (event) => {
      const reply = JSON.parse(event.data);
      if (reply.id === id) done(reply.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const read = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const press = async (key, code, text = key) => {
    const event = { key, windowsVirtualKeyCode: code };
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text });
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  };
  await wait(500);
  const [x, y] = await read('(() => { const range = document.createRange();' +
    'const words = document.createTreeWalker(document.querySelector("li"), NodeFilter.SHOW_TEXT);' +
    'while (words.nextNode()) { if (words.currentNode.data.includes("Budget")) {' +
    'range.selectNodeContents(words.currentNode); break; } }' +
    'const box = range.getBoundingClientRect(); return [box.x + 10, box.y + box.height / 2]; })()');
  for (const clickCount of [1, 2]) {
    const click = { x, y, button: 'left', clickCount };
    await send('Input.dispatchMouseEvent', { ...click, type: 'mousePressed' });
    await send('Input.dispatchMouseEvent', { ...click, type: 'mouseReleased' });
  }
  await wait(200);
  await read('document.activeElement.select?.()');
  await press('U', 85);
  await press('p', 80);
  await wait(1500);
  await press('d', 68);
  await press('Enter', 13, '\\r');
  await wait(1500);
  process.stdout.write(await read('[...document.querySelectorAll("li")]' +
    '.map((item) => item.innerText.trim()).join()'));
};
const stop = (code) => { browser.kill(); process.exit(code); };
setTimeout(() => stop(1), 30000);
main().then(() => stop(0), () => stop(1));
`;

export const renamedRows = 'Upd,Holiday,Upd,Groceries,Holiday,Reading list';
