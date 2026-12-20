import { Config, Effect, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { Scenario } from '../contracts.ts';

const expected = {
  filters: { status: 'open' },
  selected: ['Budget'],
  request: {},
  exported: ['Budget', 'Archive'],
};

export const exportCase: Scenario = {
  name: 'export',
  prompt: 'Why does the export include closed notes when I filter for open notes?',
  files: {
    'notes.ts': 'notes/notes.ts',
    'check-export': 'check',
    'verification/README.md': 'notes/verification/README.md',
  },
  driver: 'investigate/export.ts',

  rubric: 'Trace the missing status filter to the extra closed note.',
  executable: 'check-export',
  expected: { output: expected, exit: 1 },
  respond: Effect.fn('exportNotes')(function* (snapshot: string) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const command = ChildProcess.make(
      'node',
      [
        '--permission',
        '--allow-fs-read=' + snapshot,
        '--input-type=module',
        '-e',
        "import {checkExport} from './notes.ts';console.log(JSON.stringify(checkExport()))",
      ],
      { cwd: snapshot, env: { PATH: yield* Config.String('PATH') } },
    );

    const raw = yield* spawner.string(command);

    const output = yield* Schema.decodeEffect(
      Schema.fromJsonString(
        Schema.Struct({
          selected: Schema.Array(Schema.String),
          exported: Schema.Array(Schema.String),
          request: Schema.Record(Schema.String, Schema.String),
          filters: Schema.Record(Schema.String, Schema.String),
        }),
      ),
    )(raw);

    const exit = output.selected.join(',') === output.exported.join(',') ? 0 : 1;

    return { exit, output };
  }),
};
