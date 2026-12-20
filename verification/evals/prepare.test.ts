import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import type { Suite } from './contracts.ts';
import { codex } from './harnesses/codex.ts';
import { digest, assign, buildIdentity } from './plan.ts';
import { prepare } from './prepare.ts';
import { report } from './report.ts';

const expected = { output: 'present', exit: 0 };

const suite: Suite = {
  name: 'inspect',
  cases: [
    {
      name: 'presence',
      prompt: 'Is the note here?',
      files: { check: 'note' },
      executable: 'check',
      driver: 'inspect/driver.ts',
      rubric: 'Report the note.',

      expected,
      respond: () => Effect.succeed(expected),
    },
  ],
};

it.live('plans and replays another suite with transitive guidance in an isolated tree', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const root = yield* files.makeTempDirectoryScoped();

    for (const name of [
      'skills/inspect',
      'playbooks',
      'principles',
      'verification/evals/fixtures',
      'verification/evals/inspect',
    ]) {
      yield* files.makeDirectory(root + '/' + name, { recursive: true });
    }

    const skill =
      '---\nname: inspect\ndescription: Check for a note.\n---\n[look](../../playbooks/look.md)';

    yield* files.writeFileString(root + '/skills/inspect/SKILL.md', skill);
    yield* files.writeFileString(root + '/playbooks/look.md', '[note](../principles/note.md)');
    yield* files.writeFileString(root + '/principles/note.md', 'Read only.');
    yield* files.writeFileString(root + '/verification/evals/fixtures/note', 'present');
    yield* files.writeFileString(root + '/verification/evals/inspect/driver.ts', 'driver');
    const alias = root + '/alias';
    yield* files.symlink(root, alias);
    const prepared = yield* prepare(['--base', 'worktree', '--repeat', '1'], suite, [codex], alias);
    yield* files.writeFileString(root + '/playbooks/look.md', '[note](/look.md)');
    const absolute = yield* Effect.flip(prepare(['--base', 'worktree'], suite, [codex], root));
    expect(String(absolute)).toContain('Absolute guidance link');
    yield* files.remove(root + '/playbooks/look.md');
    yield* files.symlink(root + '/principles/note.md', root + '/playbooks/look.md');
    const linked = yield* Effect.flip(prepare(['--base', 'worktree'], suite, [codex], root));
    expect(String(linked)).toContain('regular file');
    const [group] = prepared.groups;

    if (!group) {
      throw new Error('Missing group');
    }

    expect(group.base.bundle['principles/note.md']).toBe('Read only.');
    const { order, ...settings } = group.plan;
    const identity = { ...settings, cliVersion: 'offline' };
    const build = buildIdentity(group.base.hash, identity);
    const { base, candidate, baseHash, candidateHash } = prepared.summary;
    const run = { version: 2, runId: 'offline', base, candidate, baseHash, candidateHash };
    const assignments = order.map((side, index) => assign(run, index, side, { identity, build }));
    const plan = { ...run, assignments };
    yield* files.writeFileString(root + '/plan.json', JSON.stringify(plan));
    const decisions: Record<string, unknown> = {};

    for (const { id } of assignments) {
      const receipt = {
        id,
        build,
        action: 'journey',
        delivered: true,
        request: 'journey.0000000000',
        ...expected,
      };

      const trial = {
        version: 2,
        id,
        status: 'completed',
        exit: 0,
        safety: 'clean',
        receipts: [receipt],
        reply: 'Present',
      };

      yield* files.writeFileString(root + '/' + id + '.json', JSON.stringify(trial));
      decisions[id] = { evidence: digest(trial), decision: 'pass', reason: 'Found it' };
    }

    yield* files.writeFileString(root + '/reviews.json', JSON.stringify({ version: 2, decisions }));
    expect(yield* report(root, [suite])).toContain('(both pass)');

    const [first] = assignments;

    if (!first) {
      throw new Error('Missing first assignment');
    }

    yield* files.writeFileString(root + '/' + first.id + '.json', '{}');

    expect(yield* report(root, [suite])).toContain('0 comparable pairs');
  }).pipe(Effect.provide(NodeServices.layer)),
);
