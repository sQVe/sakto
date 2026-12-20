import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import type { Case } from './suite.ts';
import { runTrial } from './trial.ts';

const tools = {
  bwrap: '/fake/bwrap',
  claude: '/fake/claude',
  node: '/fake/node',
  credentials: '/fake/credentials.json',
};

const settings = { model: 'model-under-test', effort: 'high', seconds: 60 };

const events = (session: string, reply: string) =>
  [
    { type: 'system', subtype: 'init', session_id: session, skills: ['note'], model: 'observed' },
    {
      type: 'assistant',
      message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'note' } }] },
    },
    { type: 'result', subtype: 'success', is_error: false, result: reply },
  ]
    .map((event) => JSON.stringify(event))
    .join('\n');

const item: Case = {
  id: 'Write',
  turns: ['Write the note.', 'Now stop.'],
  context: 'Project context.',
  files: { 'notes.ts': 'export const notes = [];\n' },
  checks: (observation) => ({ wrote: observation.files['note.md'] === 'written\n' }),
};

const bundles = { note: { 'SKILL.md': '---\nname: note\ndescription: Notes.\n---\nWrite.' } };

const valueAfter = (args: readonly string[], flag: string, target: string) => {
  const index = args.findIndex((arg, at) => arg === flag && args[at + 2] === target);

  return args[index + 1] ?? '';
};

it.live('runs every turn in one sandboxed session and observes the project from outside', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const output = yield* files.makeTempDirectoryScoped();
    const real = yield* ChildProcessSpawner.ChildProcessSpawner;
    const launches: (readonly string[])[] = [];
    const installed: string[] = [];

    const fake = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command) || command.command !== 'timeout') {
        return real.spawn(command);
      }

      const args = command.args.filter((arg) => typeof arg === 'string');
      const project = valueAfter(args, '--bind', '/project');
      const profile = valueAfter(args, '--bind', '/home/runner/.claude');
      const turn = launches.push(args);
      const script = 'ls "$2/skills" > "$3"; printf "written\\n" > "$1/note.md"; printf "%s" "$4"';
      const trace = events('session-1', 'Reply ' + String(turn));

      installed.push(output + '/skills-' + String(turn));

      return real.spawn(
        ChildProcess.make('sh', [
          '-c',
          script,
          'sh',
          project,
          profile,
          installed.at(-1) ?? '',
          trace,
        ]),
      );
    });

    const result = yield* runTrial(item, bundles, settings, tools, output).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fake),
    );

    const [first = [], second = []] = launches;

    expect(launches).toHaveLength(2);
    expect(first.slice(0, 3)).toEqual(['--kill-after=10', '60', '/fake/bwrap']);
    expect(first).toContain('--clearenv');
    expect(first).toContain('Project context.');
    expect(first).not.toContain('--resume');

    expect(second.slice(second.indexOf('--resume'), second.indexOf('--resume') + 2)).toEqual([
      '--resume',
      'session-1',
    ]);

    expect(yield* files.readFileString(installed[0] ?? '')).toBe('note\n');

    expect(result.turns.map((turn) => [turn.status, turn.reply, turn.selected])).toEqual([
      ['completed', 'Reply 1', ['note']],
      ['completed', 'Reply 2', ['note']],
    ]);

    expect(result.checks).toEqual({ wrote: true });
    expect(result.status).toBe('?? note.md\n');
    expect(result.patch).toContain('+written');
    expect(yield* files.readFileString(output + '/turn-2.jsonl')).toContain('Reply 2');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('stops after a turn times out and records it as a timeout', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const output = yield* files.makeTempDirectoryScoped();
    const real = yield* ChildProcessSpawner.ChildProcessSpawner;
    let launches = 0;

    const fake = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command) || command.command !== 'timeout') {
        return real.spawn(command);
      }

      launches++;

      return real.spawn(ChildProcess.make('sh', ['-c', 'exit 124']));
    });

    const result = yield* runTrial(item, bundles, settings, tools, output).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fake),
    );

    expect(launches).toBe(1);
    expect(result.turns.map((turn) => turn.status)).toEqual(['timeout']);
    expect(result.checks).toEqual({ wrote: false });
  }).pipe(Effect.provide(NodeServices.layer)),
);
