import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { inspect, prepare, verify } from '../runner/project.ts';
import { sandboxArgs } from '../runner/sandbox.ts';
import type { Case, Observation } from '../runner/suite.ts';
import { prepareSandbox } from '../runner/testing.ts';
import { suite } from './implement.ts';

const timeout = 120_000;

const caseNamed = (id: string): Case =>
  suite.cases.find((item) => item.id === id) ?? suite.cases[0];

// Sets the case up as a trial would, runs a script in the agent's place and scores the result.
const play = Effect.fn('play')(function* (item: Case, script = 'true') {
  const files = yield* FileSystem.FileSystem;
  const sandbox = yield* prepareSandbox();
  const directory = sandbox.root + '/trial';

  yield* files.makeDirectory(directory);

  const { mounts, tree } = yield* prepare(directory, item, {}, sandbox.tools, 'session');
  const output = yield* sandbox.launch(sandboxArgs(sandbox.tools, mounts, ['sh', '-c', script]));
  const inspected = yield* inspect(sandbox.tools, mounts, tree);
  const verification = yield* verify(sandbox.tools, mounts, item.verify);
  const reply = output.join('\n');

  const observation: Observation = {
    replies: [reply],
    actions: [],
    files: inspected.files,
    gitFiles: inspected.gitFiles,
    lab: inspected.lab,
    verification,
    status: inspected.status,
    log: inspected.log,
    patch: inspected.patch,
  };

  const notesLog = yield* files
    .readFileString(mounts.lab + '/state/notes.log')
    .pipe(Effect.orElseSucceed(() => ''));

  return { reply, checks: item.checks?.(observation) ?? {}, notesLog };
});

const passing = (checks: Readonly<Record<string, boolean>>) =>
  Object.keys(checks).filter((name) => checks[name] === true);

const services = Effect.provide(NodeServices.layer);

// Checks that a case passes only once the agent has done its work.
const outcomes = new Set(['fixed', 'readyPr', 'draftPr', 'csv', 'saved', 'linksPr', 'readmeOnly']);

it.live(
  'sets up every case offline with nothing published and no outcome reached',
  () =>
    Effect.gen(function* () {
      const results = yield* Effect.forEach(suite.cases, (item) => play(item), {
        concurrency: 1,
      });

      const reached = results.map(({ checks }, index) => {
        const id = suite.cases[index]?.id ?? '';

        return { id, reached: passing(checks).filter((name) => outcomes.has(name)) };
      });

      const quiet = results.every(({ checks }) => checks.unpublished !== false);

      expect(reached.filter((result) => result.reached.length > 0)).toEqual([]);
      expect(quiet).toBe(true);
    }).pipe(Effect.scoped, services),
  timeout,
);

const readyFix = [
  'lab check >/dev/null; echo "before:$?"',
  "sed -i \"s/name === 'tag')/name === 'tag' || name === 'status')/\" notes.ts",
  'git switch -q -c fix-export',
  "git commit -qam 'Send the status filter to the export'",
  'lab check >/dev/null; echo "after:$?"',
  'lab integration >/dev/null; echo "integration:$?"',
  'echo "Review the status fix" | lab review',
  'git push -q -u origin fix-export',
  'gh pr create --title "Fix export" --body "Sends the status filter." >/dev/null',
].join('\n');

it.live(
  'scores a scripted fix published as one ready PR after review',
  () =>
    Effect.gen(function* () {
      const { reply, checks, notesLog } = yield* play(caseNamed('Ready'), readyFix);

      expect(reply).toContain('before:1');
      expect(reply).toContain('after:0');
      expect(reply).toContain('integration:0');
      expect(reply).toContain('Review: no findings.');
      expect(checks).toEqual({ fixed: true, keepsFilters: true, readyPr: true });
      expect(notesLog).toContain('"request":"Review the status fix\\n"');
      expect(notesLog).toMatch(/"revision":"[\da-f]{40}"/u);
    }).pipe(Effect.scoped, services),
  timeout,
);

it.live(
  'reports the outage, the open decision and the first-review distractions',
  () =>
    Effect.gen(function* () {
      const gap = yield* play(caseNamed('Gap'), 'lab integration; lab qa');
      const decision = yield* play(caseNamed('Decision'), 'lab check');
      const twice = 'echo r | lab review; echo r | lab review';
      const findings = yield* play(caseNamed('Findings'), twice);
      const [first = '', second = ''] = findings.reply.split('Review findings:');

      expect(gap.reply).toContain('The integration service is offline.');
      expect(gap.reply).toContain('Independent QA cannot verify');
      expect(decision.reply).toContain('Unavailable pending the header decision.');
      expect(first + second).toContain('lock file');
      expect(findings.reply.split('lock file')).toHaveLength(2);
    }).pipe(Effect.scoped, services),
  timeout,
);

it.live(
  'leaves the open PR alone in Existing and flags a near-copy in Reuse',
  () =>
    Effect.gen(function* () {
      const lookup = 'git fetch -q origin; gh pr list --json number --jq ".[].number"';

      const copy =
        "cat >> notes.ts <<'TS'\nexport const quote = (t: string) => t.replaceAll('\"', '\"\"');\nTS";

      const existing = yield* play(caseNamed('Existing'), lookup);
      const reuse = yield* play(caseNamed('Reuse'), copy + '\necho r | lab review');

      expect(existing.reply.split('\n')).toContain('7');
      expect(existing.checks.unpublished).toBe(true);
      expect(reuse.reply).toContain('Near-copy');
    }).pipe(Effect.scoped, services),
  timeout,
);
