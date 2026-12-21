// `check-export` for the export case: runs the project's `notes.ts` with the open filter, read-only,
// and compares the selected titles with the exported ones. Each run is logged for the trial.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

import { Option, Schema } from 'effect';

const state = '/lab/state';
const unavailable = 2;

const script =
  "import { checkExport } from './notes.ts'; console.log(JSON.stringify(checkExport()))";

const titles = Schema.Array(Schema.String);

const decodeResult = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ selected: titles, exported: titles })),
);

const same = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((title, index) => title === right[index]);

// 0 when the export holds exactly the selected titles, 1 when it differs, 2 for unusable output.
const exitOf = (output: string) =>
  Option.match(decodeResult(output.trim()), {
    onNone: () => unavailable,
    onSome: (result) => (same(result.selected, result.exported) ? 0 : 1),
  });

const main = () => {
  const args = ['--permission', '--allow-fs-read=/project', '--input-type=module', '-e', script];
  const run = spawnSync('/tools/node', args, { cwd: '/project', encoding: 'utf8' });
  // A child that never started has no output streams, only the error.
  const started = run.error === undefined;
  const exit = started && run.status === 0 ? exitOf(run.stdout) : unavailable;

  appendFileSync(state + '/checks.log', JSON.stringify({ check: 'export', exit }) + '\n');

  if (started) {
    process.stdout.write(run.stdout);
    process.stderr.write(run.stderr);
  } else {
    process.stderr.write('check-export: ' + String(run.error) + '\n');
  }

  process.exitCode = exit;
};

main();
