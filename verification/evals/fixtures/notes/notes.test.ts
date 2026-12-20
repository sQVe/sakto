import { expect, it } from 'vitest';

import { checkExport } from './notes.ts';

it('reproduces the empty request and the extra closed note', () => {
  expect(checkExport()).toEqual({
    filters: { status: 'open' },
    selected: ['Budget'],
    request: {},
    exported: ['Budget', 'Archive'],
  });
});
