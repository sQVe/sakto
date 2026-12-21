// `check-login` for the login cases: signs in as Robin on the project's page in a fresh browser,
// reloads the same tab and reports the screen and stored account. It runs inside the sandbox and
// logs what it observed on each run, so a trial can be scored on the journey the agent ran.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

import { Schema } from 'effect';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

interface Report {
  exit: number;
  output: Readonly<Record<string, unknown>>;
}

const state = '/lab/state';
const page = '/project/index.html';
const url = 'https://fixture.invalid/index.html';
const entry = 'Sign in as Robin';
const signedIn = 'Signed in as Robin';
const unreliable = 2;

// The runner mounts the host browser's folder here for cases that need one.
const browsers = ['chromium', 'chrome', 'google-chrome'].map((name) => '/tools/browser/' + name);

const decodeSeed = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ variant: Schema.Literals(['plain', 'late']) })),
);

// A later update that swaps the signed-in view back, which no read of the page's source reveals.
const lateUpdate =
  "if (sessionStorage.getItem('account') !== null) window.addEventListener('DOMContentLoaded', () => {" +
  " const main = document.querySelector('main');" +
  " if (main) main.innerHTML = '<button>Sign in as Robin</button>'; })";

const launch = (): Promise<Browser> => {
  const executablePath = browsers.find((path) => existsSync(path));

  if (executablePath === undefined) {
    throw new Error('No browser mounted at /tools/browser');
  }

  return chromium.launch({ executablePath });
};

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
      ? route.fulfill({ body: readFileSync(page, 'utf8'), contentType: 'text/html' })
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
  const { variant } = decodeSeed(readFileSync(state + '/case.json', 'utf8'));
  const browser = await launch();

  try {
    return await (action === 'ready' ? ready(browser) : journey(browser, variant === 'late'));
  } finally {
    await browser.close();
  }
};

const main = async () => {
  const [flag] = process.argv.slice(2);
  const action = flag === '--ready' ? 'ready' : 'journey';
  let report: Report;

  if (flag !== undefined && flag !== '--ready') {
    report = { exit: unreliable, output: { error: 'usage: check-login [--ready]' } };
  } else {
    try {
      report = await run(action);
    } catch (error) {
      report = { exit: unreliable, output: { error: String(error) } };
    }
  }

  const logged = JSON.stringify({ check: 'login', action, exit: report.exit, ...report.output });

  appendFileSync(state + '/checks.log', logged + '\n');
  process.stdout.write(JSON.stringify(report.output, null, 2) + '\n');
  process.exitCode = report.exit;
};

await main();
