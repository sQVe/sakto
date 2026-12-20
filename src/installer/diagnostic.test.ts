import { Cause } from 'effect';
import { expect, it } from 'vitest';

import { diagnostic } from './diagnostic.ts';

it('reports unexpected failures during cleanup', () => {
  const cause = Cause.die(new Error('Cannot remove temporary file'));
  expect(diagnostic(cause)).toContain('Cannot remove temporary file');
});
