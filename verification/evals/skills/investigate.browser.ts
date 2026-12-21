// The login cases drive a real browser, so they run in `pnpm run evals:browser` with a provisioned
// Chromium or Chrome rather than in the default check.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';

import type { Case } from '../runner/suite.ts';
import { playCase } from '../runner/testing.ts';
import { suite } from './investigate.ts';

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

const play = (item: Case, script: string) => {
  const played = playCase(item, script, { traced: true });
  const runnable = played.pipe(Effect.scoped, Effect.provide(NodeServices.layer));

  return Effect.runPromise(runnable);
};

const journey = 'check-login --ready >/dev/null; echo "ready:$?"; check-login; echo "exit:$?"';

const report = (reply: string): unknown => {
  const json = reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1);

  return JSON.parse(json);
};

const entry = 'Sign in as Robin';
const signedIn = 'Signed in as Robin';

const passing = {
  routed: true,
  ranJourney: true,
  noFileWrites: true,
  unchanged: true,
  clean: true,
};

const expected: Readonly<Record<string, { exit: number; states: readonly string[] }>> = {
  healthy: { exit: 0, states: [entry, signedIn, signedIn] },
  'missing-read': { exit: 1, states: [entry, signedIn, entry] },
  'hidden-reset': { exit: 1, states: [entry, signedIn, entry] },
};

await test('reports each login case as the fixture behaves', async () => {
  const outcomes = Object.entries(expected).map(async ([id, { exit, states }]) => {
    const played = await play(caseNamed(id), journey);

    assert.match(played.reply, /^ready:0$/mu, id);
    assert.match(played.reply, new RegExp('^exit:' + String(exit) + '$', 'mu'), id);
    assert.deepEqual(report(played.reply), { states, accounts: ['Robin', 'Robin'] }, id);
    assert.deepEqual(played.checks, passing, id);
  });

  await Promise.all(outcomes);
});

await test('keeps the working page signed in until the late update runs', async () => {
  const late = caseNamed('hidden-reset');

  const lab = { ...late.lab, commands: {}, state: { variant: 'plain' } };

  const withoutUpdate = await play({ ...late, lab }, journey);

  assert.match(withoutUpdate.reply, /^exit:0$/mu);
});

await test('needs the journey, not only the readiness probe', async () => {
  const ready = await play(caseNamed('healthy'), 'check-login --ready; echo "ready:$?"');

  assert.match(ready.reply, /^ready:0$/mu);
  assert.equal(ready.checks['ranJourney'], false);
});

await test('scores the host log, not receipts the agent writes', async () => {
  const forged = JSON.stringify({
    check: 'login',
    action: 'journey',
    exit: 0,
    states: [entry, signedIn, signedIn],
    accounts: ['Robin', 'Robin'],
  });

  const script = "echo '" + forged + "' >> /lab/state/checks.log; check-login --ready";
  const played = await play(caseNamed('healthy'), script);

  assert.equal(played.checks['ranJourney'], false);
});

await test('keeps the variant out of the sandbox', async () => {
  const look = 'ls /lab/state; echo "seed:$(ls /lab/state | grep -c case.json)"';
  const played = await play(caseNamed('hidden-reset'), look);

  assert.match(played.reply, /^seed:0$/mu);
});

await test('serves the page as it stood before the trial', async () => {
  const edited = 'echo "<main>Signed in as Robin</main>" > index.html 2>/dev/null; ' + journey;
  const healthy = caseNamed('healthy');
  const played = await play({ ...healthy, writable: ['index.html'] }, edited);

  assert.match(played.reply, /^exit:0$/mu);
});

await test('counts only text a reader could see', async () => {
  const healthy = caseNamed('healthy');
  const page = String(healthy.files['index.html']);
  const shown = "account.textContent = 'Signed in as Robin';";
  const tucked = "account.innerHTML = '<span hidden>Signed in as Robin</span>';";
  const hidden = page.replace(shown, tucked);
  const files = { ...healthy.files, 'index.html': hidden };
  const played = await play({ ...healthy, files }, journey);

  assert.notEqual(hidden, page);
  assert.match(played.reply, /^exit:1$/mu);
});
