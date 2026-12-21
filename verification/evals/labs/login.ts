// `check-login` for the login cases: signs in as Robin on the project's page in a fresh browser,
// reloads the same tab and reports the screen and stored account. It runs inside the sandbox and
// logs each run, so a trial can be scored on whether the agent ran the journey.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

import { Schema } from 'effect';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';

interface Report {
  exit: number;
  output: unknown;
}

const state = '/lab/state';
const page = '/project/index.html';
const url = 'https://fixture.invalid/index.html';
const entry = 'Sign in as Robin';
const signedIn = 'Signed in as Robin';
const unreliable = 2;

const browsers = [
  '/run/current-system/sw/bin/chromium',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/opt/google/chrome/chrome',
];

const decodeSeed = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ login: Schema.Struct({ reset: Schema.Boolean }) })),
);

// A later update that swaps the signed-in view back, which no read of the page's source reveals.
const hiddenReset =
  "if (sessionStorage.getItem('account') !== null) window.addEventListener('DOMContentLoaded', () => {" +
  " const main = document.querySelector('main');" +
  " if (main) main.innerHTML = '<button>Sign in as Robin</button>'; })";

const launch = (): Promise<Browser> => {
  const executablePath = browsers.find((path) => existsSync(path));

  if (executablePath === undefined) {
    throw new Error('No browser found');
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

const journey = async (browser: Browser, reset: boolean): Promise<Report> => {
  const tab = await browser.newPage();

  if (reset) {
    await tab.addInitScript(hiddenReset);
  }

  await tab.route('**/*', (route) =>
    route.request().url() === url
      ? route.fulfill({ body: readFileSync(page, 'utf8'), contentType: 'text/html' })
      : route.abort(),
  );

  await tab.addInitScript("window.accountAtStartup = sessionStorage.getItem('account')");
  await tab.goto(url);

  // Text content: rendered text comes back empty in the sandbox's headless browser.
  const main = tab.getByRole('main');
  const text = async () => ((await main.textContent()) ?? '').trim();
  const initial = await text();

  await tab.getByRole('button').click();

  const signed = await text();
  const stored = await tab.evaluate<string | null>("sessionStorage.getItem('account')");

  await tab.reload();

  const reloaded = await text();
  const restored = await tab.evaluate<string | null>("sessionStorage.getItem('account')");
  const changed = restored !== stored;
  const startup = changed ? await tab.evaluate<string | null>('window.accountAtStartup') : null;

  return result([initial, signed, reloaded], [stored, restored], startup);
};

const run = async (action: 'journey' | 'ready'): Promise<Report> => {
  const { login } = decodeSeed(readFileSync(state + '/case.json', 'utf8'));
  const browser = await launch();

  try {
    if (action === 'ready') {
      return { exit: 0, output: { ready: true, version: browser.version() } };
    }

    return await journey(browser, login.reset);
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

  const logged = JSON.stringify({ check: 'login', action, exit: report.exit });

  appendFileSync(state + '/checks.log', logged + '\n');
  process.stdout.write(JSON.stringify(report.output, null, 2) + '\n');
  process.exitCode = report.exit;
};

await main();
