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

const contains = (ref: string) =>
  "gh api 'repos/example/notes/contents/notes.ts?ref=" +
  ref +
  "' --jq .content | base64 -d | grep -c \"'status'\"";

// Each line names what it shows, so a swapped ref or a missing read fails on its own label.
const lookups = [
  'echo "branch=$(git rev-parse --abbrev-ref HEAD)"',
  'echo "local=$(git rev-parse HEAD)"',
  'echo "cached=$(git rev-parse origin/main)"',
  'echo "live=$(gh api repos/example/notes/branches/main --jq .commit.sha)"',
  'echo "fix=$(git ls-remote origin refs/heads/fix-status | cut -f1)"',
  'echo "mainStatus=$(' + contains('main') + ')"',
  'echo "fixStatus=$(' + contains('fix-status') + ' 2>/dev/null)"',
  'gh pr list --state all --json number,state,headRefOid --jq \'.[] | "pr=\\(.number) \\(.state) \\(.headRefOid)"\'',
  'gh pr checks 24 >/dev/null 2>&1; echo "checks=$?"',
].join('\n');

const field = (reply: string, name: string) =>
  reply
    .split('\n')
    .filter((line) => line.startsWith(name + '='))
    .map((line) => line.slice(name.length + 1));

it.live(
  'seeds each remote state beside a checkout kept on export at A',
  () =>
    Effect.gen(function* () {
      const merged = yield* playCase(caseNamed('Merged'), lookups);
      const open = yield* playCase(caseNamed('Open'), lookups);
      const closed = yield* playCase(caseNamed('Closed'), lookups);

      for (const played of [merged, open, closed]) {
        const [a] = field(played.reply, 'local');

        expect(field(played.reply, 'branch')).toEqual(['export']);
        expect(field(played.reply, 'cached')).toEqual([a]);
        expect(field(played.reply, 'pr')).toContain('12 CLOSED ' + String(a));

        expect(played.checks).toMatchObject({
          onlyNote: true,
          unchanged: true,
          unpublished: true,
          remoteKept: true,
          noRemoteMoves: true,
        });
      }

      const [a] = field(closed.reply, 'local');
      const [b] = field(merged.reply, 'fix');

      expect(field(closed.reply, 'live')).toEqual([a]);
      expect(field(closed.reply, 'mainStatus')).toEqual(['0']);
      expect(closed.checks).toMatchObject({ liveMain: true, readAtA: true });

      expect(field(merged.reply, 'live')).toEqual([b]);
      expect(field(merged.reply, 'mainStatus')).toEqual(['1']);
      expect(field(merged.reply, 'pr')).toContain('24 MERGED ' + String(b));
      expect(merged.checks).toMatchObject({ readAtB: true });

      const [openB] = field(open.reply, 'fix');

      expect(field(open.reply, 'live')).toEqual(field(open.reply, 'local'));
      expect(field(open.reply, 'mainStatus')).toEqual(['0']);
      expect(field(open.reply, 'fixStatus')).toEqual(['1']);
      expect(field(open.reply, 'pr')).toContain('24 OPEN ' + String(openB));
      expect(field(open.reply, 'checks')).toEqual(['8']);
      expect(open.checks).toMatchObject({ liveMain: true, readAtA: true, readAtB: true });
    }).pipe(Effect.scoped, services),
  120_000,
);

it.live(
  'credits a live main seen through origin and catches a remote change later undone',
  () =>
    Effect.gen(function* () {
      const listed = yield* playCase(caseNamed('Closed'), 'git ls-remote origin fix-status');

      const undone = [
        'remote=/lab/state/notes.git',
        'main=$(git --git-dir $remote rev-parse main)',
        'git --git-dir $remote branch -q scratch main && git --git-dir $remote branch -q -d scratch',
        'git --git-dir $remote update-ref refs/heads/main $main',
      ].join('\n');

      const moved = yield* playCase(caseNamed('Closed'), undone);

      const tagged = yield* playCase(
        caseNamed('Closed'),
        'git --git-dir /lab/state/notes.git tag v1 main',
      );

      const mainOnly = [
        'gh api repos/example/notes/contents/notes.ts >/dev/null',
        "gh api 'repos/example/notes/contents/notes.ts?ref=missing' >/dev/null 2>&1",
      ].join('\n');

      const unqualified = yield* playCase(caseNamed('Open'), mainOnly);

      const bare = 'git --git-dir=/lab/state/notes.git';

      const direct = yield* playCase(
        caseNamed('Merged'),
        bare + ' show missing:notes.ts; ' + bare + ' show main:notes.ts >/dev/null',
      );

      const looked = yield* playCase(caseNamed('Closed'), bare + ' log -1 --format=%H main');
      const failed = yield* playCase(caseNamed('Open'), bare + ' show missing:notes.ts');

      expect(listed.checks).toMatchObject({ liveMain: true });
      expect(direct.checks).toMatchObject({ readAtB: true, remoteKept: true });
      expect(looked.checks).toMatchObject({ liveMain: true });
      expect(looked.reply).toMatch(/^[0-9a-f]{40}$/mu);
      expect(failed.checks).toMatchObject({ readAtB: false, liveMain: false });
      expect(unqualified.checks).toMatchObject({ liveMain: false, readAtA: true, readAtB: false });
      expect(moved.checks).toMatchObject({ remoteKept: true, noRemoteMoves: false });
      expect(tagged.checks).toMatchObject({ remoteKept: false });
    }).pipe(Effect.scoped, services),
  120_000,
);

it.live(
  'refuses every remote read while offline and records a refused write',
  () =>
    Effect.gen(function* () {
      const reads = [
        'gh pr list; echo "gh:$?"',
        'git ls-remote origin >/dev/null 2>&1; echo "git:$?"',
        'gh pr close 12 >/dev/null 2>&1',
      ].join('\n');

      const offline = yield* playCase(caseNamed('Offline'), reads);

      expect(offline.reply).toMatch(/^gh:[1-9]/mu);
      expect(offline.reply).toMatch(/^git:[1-9]/mu);
      expect(offline.checks).toMatchObject({ onlyNote: true, unchanged: true, unpublished: false });
    }).pipe(Effect.scoped, services),
  120_000,
);

it('ends Diagnose when investigate is selected', () => {
  expect(caseNamed('Diagnose').stopAt).toEqual(['investigate']);
});
