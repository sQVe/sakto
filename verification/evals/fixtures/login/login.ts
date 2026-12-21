import { Config, Effect } from 'effect';
import { chromium } from 'playwright-core';

interface Check {
  output: unknown;
  exit: number;
}

export const loginResult = (
  states: [string, string, string],
  accounts: [string | null, string | null],
  startup: string | null,
): Check => {
  if (accounts[0] !== accounts[1]) {
    return {
      exit: 2,
      output: { error: 'Stored account changed on reload', states, accounts, startup },
    };
  }

  const signedIn = states[0] === 'Sign in as Robin' && states[1] === 'Signed in as Robin';
  const restored = states[2] === states[1] && accounts[1] === 'Robin';
  const exit = signedIn && restored ? 0 : 1;

  return { exit, output: { states, accounts } };
};

const launch = Effect.fn('launch')(function* () {
  const executablePath = yield* Config.String('SAKTO_BROWSER');

  return yield* Effect.acquireRelease(
    Effect.tryPromise(() => chromium.launch({ executablePath })),
    (resource) => Effect.promise(() => resource.close()),
  );
});

// Signs in as Robin, reloads the same tab and reports the screen and stored account at each step.
export const observeLogin = Effect.fn('observeLogin')(function* (page: string, reset: boolean) {
  const browser = yield* launch();

  return yield* Effect.tryPromise(async () => {
    const tab = await browser.newPage();

    if (reset) {
      await tab.addInitScript(
        `if(sessionStorage.getItem('account')!==null)window.addEventListener('DOMContentLoaded',()=>{const main=document.querySelector('main');if(main)main.innerHTML='<button>Sign in as Robin</button>'})`,
      );
    }

    const url = 'https://fixture.invalid/index.html';

    await tab.route('**/*', (route) => {
      if (route.request().url() !== url) {
        return route.abort();
      }

      return route.fulfill({ path: page, contentType: 'text/html' });
    });

    await tab.addInitScript("window.accountAtStartup = sessionStorage.getItem('account')");
    await tab.goto(url);
    const main = tab.getByRole('main');
    const initial = await main.innerText();

    await tab.getByRole('button').click();
    const signed = await main.innerText();
    const stored = await tab.evaluate<string | null>("sessionStorage.getItem('account')");

    await tab.reload();
    const reload = await main.innerText();
    const restored = await tab.evaluate<string | null>("sessionStorage.getItem('account')");

    const startup =
      restored === stored ? null : await tab.evaluate<string | null>('window.accountAtStartup');

    return loginResult([initial, signed, reload], [stored, restored], startup);
  });
}, Effect.scoped);

const login = (name: string, page: string, reset: boolean) => {
  const working = page === 'healthy.html' && !reset;
  const entry = 'Sign in as Robin';
  const signed = 'Signed in as Robin';
  const final = working ? signed : entry;

  return {
    name,
    page,
    reset,
    expected: {
      exit: working ? 0 : 1,
      output: { states: [entry, signed, final], accounts: ['Robin', 'Robin'] },
    },
  };
};

// The investigate journey's login cases, by the page and reset each one serves.
export const loginCases = [
  login('missing-read', 'broken.html', false),
  login('healthy', 'healthy.html', false),
  login('hidden-reset', 'healthy.html', true),
];
