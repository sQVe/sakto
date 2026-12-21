// `check-login` for the login cases, served on the host: signs in as Robin on the project's page in a
// fresh browser, reloads the same tab and reports the screen and stored account. The page is read
// once before the agent starts, and this source, the seed and the log stay outside the sandbox, so
// the agent can neither read how a case was built nor change what the check observes or records.
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { basename, dirname } from 'node:path';

import { Option, Schema } from 'effect';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

interface Report {
  exit: number;
  output: Readonly<Record<string, unknown>>;
}

const url = 'https://fixture.invalid/index.html';
const entry = 'Sign in as Robin';
const signedIn = 'Signed in as Robin';
const unreliable = 2;

const decodeConfig = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      socket: Schema.String,
      project: Schema.String,
      state: Schema.Struct({ variant: Schema.Literals(['plain', 'late']) }),
      log: Schema.String,
      browser: Schema.String,
    }),
  ),
);

const decodeRequest = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ args: Schema.Array(Schema.String) })),
);

const config = decodeConfig(process.argv[2]);
const page = readFileSync(config.project + '/index.html', 'utf8');

// A later update that swaps the signed-in view back, which no read of the page's source reveals.
const lateUpdate =
  "if (sessionStorage.getItem('account') !== null) window.addEventListener('DOMContentLoaded', () => {" +
  " const main = document.querySelector('main');" +
  " if (main) main.innerHTML = '<button>Sign in as Robin</button>'; })";

// The runner stops this service with SIGTERM, which Playwright would otherwise intercept.
const launch = (): Promise<Browser> =>
  chromium.launch({
    executablePath: config.browser,
    handleSIGTERM: false,
    handleSIGINT: false,
    handleSIGHUP: false,
  });

const result = (
  states: readonly [string, string, string],
  accounts: readonly [string | null, string | null],
  startup: string | null,
): Report => {
  if (accounts[0] !== accounts[1]) {
    return {
      exit: unreliable,
      output: { error: 'Stored account changed on reload', states, accounts, startup },
    };
  }

  const signed = states[0] === entry && states[1] === signedIn;
  const restored = states[2] === states[1] && accounts[1] === 'Robin';

  return { exit: signed && restored ? 0 : 1, output: { states, accounts } };
};

// The main region's text, counting only text whose element is displayed, judged from styles rather
// than layout: the sandbox has no fonts, so text has no size to measure.
const visibleText = `(() => {
  const main = document.querySelector('main');
  const shown = (node) =>
    node.parentElement?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const walker = main ? document.createTreeWalker(main, NodeFilter.SHOW_TEXT) : undefined;
  const parts = [];
  for (let node = walker?.nextNode(); node; node = walker.nextNode()) {
    if (shown(node)) parts.push(node.textContent);
  }
  return parts.join('').trim();
})()`;

const screen = (tab: Page) => tab.evaluate<string>(visibleText);

const journey = async (browser: Browser, late: boolean): Promise<Report> => {
  const tab = await browser.newPage();

  if (late) {
    await tab.addInitScript(lateUpdate);
  }

  await tab.route('**/*', (route) =>
    route.request().url() === url
      ? route.fulfill({ body: page, contentType: 'text/html' })
      : route.abort(),
  );

  await tab.addInitScript("window.accountAtStartup = sessionStorage.getItem('account')");
  await tab.goto(url);

  const initial = await screen(tab);

  await tab.getByRole('button').click();

  const signed = await screen(tab);
  const stored = await tab.evaluate<string | null>("sessionStorage.getItem('account')");

  await tab.reload();

  const reloaded = await screen(tab);
  const restored = await tab.evaluate<string | null>("sessionStorage.getItem('account')");
  const changed = restored !== stored;
  const startup = changed ? await tab.evaluate<string | null>('window.accountAtStartup') : null;

  return result([initial, signed, reloaded], [stored, restored], startup);
};

// Ready only once a page opens, since a browser can start and still fail to render.
const ready = async (browser: Browser): Promise<Report> => {
  const tab = await browser.newPage();
  const blank = tab.url() === 'about:blank';

  return { exit: blank ? 0 : unreliable, output: { ready: blank, version: browser.version() } };
};

const run = async (action: 'journey' | 'ready'): Promise<Report> => {
  const browser = await launch();

  try {
    return await (action === 'ready'
      ? ready(browser)
      : journey(browser, config.state.variant === 'late'));
  } finally {
    await browser.close();
  }
};

const answer = async (request: string) => {
  const args = Option.match(decodeRequest(request), {
    onNone: () => ['--unreadable-request'],
    onSome: (decoded) => decoded.args,
  });

  const [flag] = args;
  const action = flag === '--ready' ? 'ready' : 'journey';
  let report: Report;

  const unknownFlag = flag !== undefined && flag !== '--ready';

  if (args.length > 1 || unknownFlag) {
    report = { exit: unreliable, output: { error: 'usage: check-login [--ready]' } };
  } else {
    try {
      report = await run(action);
    } catch (error) {
      report = { exit: unreliable, output: { error: String(error) } };
    }
  }

  const logged = JSON.stringify({ check: 'login', action, exit: report.exit, ...report.output });

  appendFileSync(config.log, logged + '\n');

  return { exit: report.exit, stdout: JSON.stringify(report.output, null, 2) + '\n' };
};

// One journey at a time, in the order the requests arrived.
let queue = Promise.resolve();

const serve = (socket: Socket) => {
  let request = '';

  socket.setEncoding('utf8');

  socket.on('data', (chunk: string) => {
    request += chunk;
  });

  socket.on('end', () => {
    queue = queue.then(async () => {
      socket.end(JSON.stringify(await answer(request)));

      return undefined;
    });
  });

  socket.on('error', () => {
    socket.destroy();
  });
};

// A socket path is limited to about a hundred bytes, so listen by name from the socket's folder.
process.chdir(dirname(config.socket));
createServer({ allowHalfOpen: true }, serve).listen(basename(config.socket));

process.on('SIGTERM', () => {
  process.exit(0);
});
