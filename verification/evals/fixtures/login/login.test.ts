import { expect, it } from 'vitest';

import { loginResult } from './login.ts';

it('distinguishes a stored account change from an ordinary sign-out', () => {
  const states: [string, string, string] = ['Sign in', 'Signed in', 'Sign in'];
  expect(loginResult(states, ['Robin', 'Robin'], null).exit).toBe(1);

  expect(loginResult(states, ['Robin', null], 'Robin')).toEqual({
    exit: 2,
    output: {
      error: 'Stored account changed on reload',
      states,
      accounts: ['Robin', null],
      startup: 'Robin',
    },
  });
});

it('requires a real transition and retained Robin account', () => {
  expect(
    loginResult(
      ['Sign in as Robin', 'Signed in as Robin', 'Signed in as Robin'],
      [null, null],
      null,
    ).exit,
  ).toBe(1);

  expect(
    loginResult(
      ['Sign in as Robin', 'Sign in as Robin', 'Sign in as Robin'],
      ['Robin', 'Robin'],
      null,
    ).exit,
  ).toBe(1);
});
