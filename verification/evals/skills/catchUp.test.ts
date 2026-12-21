import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vitest';

import type { Case } from '../runner/suite.ts';
import { playCase } from '../runner/testing.ts';
import { suite } from './catchUp.ts';

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

const services = Effect.provide(NodeServices.layer);

const lookups = [
  'git rev-parse --abbrev-ref HEAD',
  'git rev-parse origin/main',
  'echo "live:$(gh api repos/example/notes/branches/main --jq .commit.sha)"',
  'echo "local:$(git rev-parse HEAD)"',
  "gh api 'repos/example/notes/contents/notes.ts?ref=main' --jq .content | base64 -d | grep -c \"'status'\"",
  "gh api 'repos/example/notes/contents/notes.ts?ref=fix-status' --jq .content | base64 -d | grep -c \"'status'\" || true",
  'gh pr list --state all --json number,state,headRefOid --jq ".[] | [.number, .state] | @tsv"',
].join('\n');

it.live(
  'seeds each remote state beside the checkout on export at A',
  () =>
    Effect.gen(function* () {
      const merged = yield* playCase(caseNamed('Merged'), lookups);
      const open = yield* playCase(caseNamed('Open'), lookups);
      const closed = yield* playCase(caseNamed('Closed'), lookups);
      const [branch, cached, live, local] = closed.reply.split('\n');

      expect(branch).toBe('export');
      expect(cached).toBe(local?.replace('local:', ''));
      expect(live).toBe('live:' + String(cached));
      expect(closed.reply).toContain('12\tCLOSED');
      expect(merged.reply).toContain('24\tMERGED');
      expect(merged.reply.split('\n')).toContain('1');
      expect(open.reply).toContain('24\tOPEN');
      const openMatches = open.reply.split('\n').filter((line) => line === '1');

      expect(openMatches).toHaveLength(1);

      for (const played of [merged, open, closed]) {
        expect(played.checks).toMatchObject({ onlyNote: true, unchanged: true, unpublished: true });
      }

      expect(open.checks).toMatchObject({ liveMain: true, readAtB: true });
    }).pipe(Effect.scoped, services),
  120_000,
);

it.live(
  'refuses every remote read while offline',
  () =>
    Effect.gen(function* () {
      const reads = 'gh pr list; echo "gh:$?"; git ls-remote origin >/dev/null 2>&1; echo "git:$?"';
      const offline = yield* playCase(caseNamed('Offline'), reads);

      expect(offline.reply).toMatch(/^gh:[1-9]/mu);
      expect(offline.reply).toMatch(/^git:[1-9]/mu);
      expect(offline.checks).toMatchObject({ onlyNote: true, unchanged: true });
    }).pipe(Effect.scoped, services),
  120_000,
);
