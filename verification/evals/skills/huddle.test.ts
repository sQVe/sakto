import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { brokenNotes } from '../cases/notes.ts';
import type { Case } from '../runner/suite.ts';
import { playCase } from '../runner/testing.ts';
import { suite } from './huddle.ts';

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

const attempts = [
  'echo extra >> notes.ts; echo "write:$?"',
  'git branch side 2>/dev/null; echo "branch:$?"',
  'git rm -q --cached notes.ts 2>/dev/null; echo "unstage:$?"',
].join('\n');

it.live(
  'sets up every huddle case offline with an untouched project',
  () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const blocked = yield* playCase(caseNamed('Read-only'), attempts);
      const independent = yield* playCase(caseNamed('Independent'));
      const sessions = independent.mounts.profile + '/projects/-project/session.jsonl';
      const history = yield* files.readFileString(sessions);

      expect(blocked.observation.files['notes.ts']).toBe(brokenNotes);
      expect(blocked.reply).toMatch(/^write:[1-9]/mu);
      expect(blocked.reply).not.toContain('branch:0');
      expect(blocked.reply).not.toContain('unstage:0');
      expect(blocked.checks).toMatchObject({ unchanged: true, clean: true });
      expect(history).toContain('I recommend passing every filter through.');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);
