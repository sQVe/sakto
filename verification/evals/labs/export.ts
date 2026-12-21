// `check-export` for the export case: runs the project's `notes.ts` with the open filter, read-only,
// and compares the selected titles with the exported ones. Each run is logged for the trial.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const state = '/lab/state';
const unavailable = 2;

const script =
  "import { checkExport } from './notes.ts'; console.log(JSON.stringify(checkExport()))";

const titles = (value: unknown) => (Array.isArray(value) ? value.map(String).join(',') : '');

const exitOf = (output: string) => {
  try {
    const parsed: unknown = JSON.parse(output);
    const result = typeof parsed === 'object' && parsed !== null ? parsed : {};
    const selected = 'selected' in result ? titles(result.selected) : undefined;
    const exported = 'exported' in result ? titles(result.exported) : undefined;

    return selected !== undefined && selected === exported ? 0 : 1;
  } catch {
    return unavailable;
  }
};

const main = () => {
  const args = ['--permission', '--allow-fs-read=/project', '--input-type=module', '-e', script];
  const run = spawnSync('/tools/node', args, { cwd: '/project', encoding: 'utf8' });
  const exit = run.status === 0 ? exitOf(run.stdout) : unavailable;

  appendFileSync(state + '/checks.log', JSON.stringify({ check: 'export', exit }) + '\n');
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  process.exitCode = exit;
};

main();
