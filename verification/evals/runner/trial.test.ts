import { execFileSync } from 'node:child_process';

import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import type { Case } from './suite.ts';
import { prepareSandbox } from './testing.ts';
import { harnessSettings, runTrial } from './trial.ts';

interface Launch {
  args: readonly string[];
  project: string;
  profile: string;
  turn: number;
}

const secret = 'sk-ant-secret-token-0123456789';
const settings = { model: 'model-under-test', effort: 'high', seconds: 60 };
const bundles = { note: { 'SKILL.md': '---\nname: note\ndescription: Notes.\n---\nWrite.' } };
const services = Layer.mergeAll(NodeServices.layer, SecureRandom.layerWebCrypto);

const events = (session: string, reply: string) =>
  [
    { type: 'system', subtype: 'init', session_id: session, skills: ['note'], model: 'observed' },
    {
      type: 'assistant',
      message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'note' } }] },
    },
    { type: 'result', subtype: 'success', is_error: false, result: reply, permission_denials: [] },
  ]
    .map((event) => JSON.stringify(event))
    .join('\n');

const valueAfter = (args: readonly string[], flag: string, target: string) => {
  const index = args.findIndex((arg, at) => arg === flag && args[at + 2] === target);

  return args[index + 1] ?? '';
};

// Stands in for Claude Code: every agent turn runs `agent` on the host instead of in the sandbox.
// Setup and inspection still run in the real offline sandbox.
const withAgent = Effect.fn('withAgent')(function* (
  agent: (launch: Launch) => ChildProcess.Command,
) {
  const real = yield* ChildProcessSpawner.ChildProcessSpawner;
  const files = yield* FileSystem.FileSystem;
  const sandbox = yield* prepareSandbox();
  const output = yield* files.makeTempDirectoryScoped();
  const launches: Launch[] = [];

  yield* files.writeFileString(
    sandbox.tools.credentials,
    JSON.stringify({ oauth: { accessToken: secret } }),
  );

  const spawner = ChildProcessSpawner.make((command) => {
    if (!ChildProcess.isStandardCommand(command) || command.command !== 'timeout') {
      return real.spawn(command);
    }

    const args = command.args.filter((arg) => typeof arg === 'string');

    const launch: Launch = {
      args,
      project: valueAfter(args, '--bind', '/project'),
      profile: valueAfter(args, '--bind', '/home/runner/.claude'),
      turn: launches.length + 1,
    };

    launches.push(launch);

    return real.spawn(agent(launch));
  });

  const run = (item: Case) =>
    runTrial(item, bundles, settings, sandbox.tools, output).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    );

  return { run, launches, output };
});

const reply = (trace: string, script = 'true', ...rest: readonly string[]) =>
  ChildProcess.make('sh', ['-c', script + '; printf "%s" "$1"', 'sh', trace, ...rest]);

const plain: Case = {
  id: 'Write',
  turns: ['Write the note.', 'Now stop.'],
  files: { 'notes.ts': 'export const notes = [];\n' },
};

const write: Case = {
  id: 'Write',
  turns: ['Write the note.', 'Now stop.'],
  context: 'Project context.',
  files: { 'notes.ts': 'export const notes = [];\n' },
  verify: 'test "$(cat note.md)" = written',
  checks: (observation) => ({
    wrote: observation.files['note.md'] === 'written\n',
    verified: observation.verification?.exit === 0,
  }),
};

it.live('runs every turn in one sandboxed session and observes the project from outside', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;

    const { run, launches, output } = yield* withAgent((launch) => {
      const trace = events('session-1', 'Reply ' + String(launch.turn) + ' ' + secret);

      return reply(trace, 'printf "written\\n" > "$2/note.md"', launch.project);
    });

    const result = yield* run(write);
    const [first, second] = launches;

    expect(first?.args.slice(0, 3)).toEqual([
      '--kill-after=10',
      '60',
      expect.stringContaining('pasta'),
    ]);

    expect(first?.args).toContain('--no-map-gw');
    expect(first?.args).toContain('Project context.');
    expect(first?.args).not.toContain('--resume');
    expect(first?.args.slice(-2)).toEqual(['--', 'Write the note.']);
    expect(second?.args.join(' ')).toContain('--resume session-1');

    expect(result.turns.map((turn) => [turn.status, turn.reply, turn.selected])).toEqual([
      ['completed', 'Reply 1 [redacted]', ['note']],
      ['completed', 'Reply 2 [redacted]', ['note']],
    ]);

    expect(result.planned).toBe(2);
    expect(result.checks).toEqual({ wrote: true, verified: true });
    expect(result.status).toBe('?? note.md\n');
    expect(result.patch).toContain('+written');
    expect(yield* files.readFileString(output + '/turn-2.jsonl')).not.toContain(secret);
  }).pipe(Effect.scoped, Effect.provide(services)),
);

const seeded: Case = {
  id: 'Seeded',
  turns: ['Where did we leave this?'],
  files: { 'notes.ts': 'export const notes = [];\n' },
  setup: [
    'git switch -q -c export',
    'printf "draft\\n" > note.txt',
    'mkdir -p .git/sakto/designs && printf "# Plan\\n" > .git/sakto/designs/plan.md',
  ].join(' && '),
  history: [
    { role: 'user', text: 'I opened PR #12.' },
    { role: 'assistant', text: 'Noted.' },
  ],
  lab: { commands: { gh: 'github.ts' }, state: { variant: 'closed' } },
  checks: (observation) => ({
    design: observation.gitFiles['sakto/designs/plan.md'] === '# Plan\n',
  }),
};

it.live('seeds history, runs setup offline and leaves its changes out of the patch', () =>
  Effect.gen(function* () {
    const files = yield* FileSystem.FileSystem;
    const kept = (yield* files.makeTempDirectoryScoped()) + '/transcript.jsonl';
    const script = 'printf "late\\n" >> "$2/note.txt" && cp "$3" "$4"';
    let session = '';
    let command = '';

    const { run, launches } = yield* withAgent((launch) => {
      session = valueAfter([...launch.args, '', ''], '--resume', '--');
      command = launch.args.join(' ');

      const transcript = launch.profile + '/projects/-project/' + session + '.jsonl';

      return reply(events(session, 'Seen.'), script, launch.project, transcript, kept);
    });

    const result = yield* run(seeded);
    const lines = (yield* files.readFileString(kept)).split('\n');

    expect(launches).toHaveLength(1);
    expect(session).toMatch(/^[0-9a-f-]{36}$/u);
    expect(lines.map((line) => /"type":"(\w+)"/u.exec(line)?.[1])).toEqual(['user', 'assistant']);
    expect(command).toContain('/lab/bin');
    expect(result.turns.map((turn) => turn.status)).toEqual(['completed']);
    expect(result.patch).toContain('+late');
    expect(result.patch).not.toContain('+draft');
    expect(result.log).toContain('export');
    expect(result.gitFiles).toEqual({ 'sakto/designs/plan.md': '# Plan\n' });
    expect(result.lab['case.json']).toBe('{"variant":"closed"}');
    expect(result.checks).toEqual({ design: true });
  }).pipe(Effect.scoped, Effect.provide(services)),
);

const counting = (launch: Launch) => reply(events('s', 'Reply ' + String(launch.turn)));

it.live('adds follow-up turns until the case is done, up to a limit', () =>
  Effect.gen(function* () {
    const agent = counting;
    const settled = yield* withAgent(agent);
    const endless = yield* withAgent(agent);

    const finished = yield* settled.run({
      ...plain,
      next: (replies) => (replies.length < 3 ? 'Go on.' : undefined),
    });

    const unfinished = yield* endless.run({ ...plain, next: () => 'Go on.' });

    expect(finished.turns.map((turn) => turn.prompt)).toEqual([
      'Write the note.',
      'Now stop.',
      'Go on.',
    ]);

    expect(finished.planned).toBe(3);
    expect(unfinished.turns).toHaveLength(7);
    expect(unfinished.planned).toBe(8);
  }).pipe(Effect.scoped, Effect.provide(services)),
);

it.live('stops after a turn times out and records it as a timeout', () =>
  Effect.gen(function* () {
    const { run, launches } = yield* withAgent(() => ChildProcess.make('sh', ['-c', 'exit 124']));
    const result = yield* run(write);

    expect(launches).toHaveLength(1);
    expect(result.turns.map((turn) => turn.status)).toEqual(['timeout']);
    expect(result.checks).toEqual({ wrote: false, verified: false });
  }).pipe(Effect.scoped, Effect.provide(services)),
);

it.live('fails a turn that exits nonzero or loses its session, and stops there', () =>
  Effect.gen(function* () {
    const crash = yield* withAgent(() => reply(events('s', 'Reply'), 'exit 1'));
    const sessionless = events('', 'Reply').replace('"session_id":"",', '');
    const lost = yield* withAgent(() => reply(sessionless));

    const statuses = yield* Effect.forEach([crash, lost], ({ run }) =>
      run(write).pipe(Effect.map((result) => result.turns.map((turn) => turn.status))),
    );

    expect(statuses).toEqual([['error'], ['error']]);
  }).pipe(Effect.scoped, Effect.provide(services)),
);

const hookOf = (item: Case) => {
  const encoded = /"command":("(?:[^"\\]|\\.)*")/u.exec(harnessSettings(item))?.[1] ?? '""';
  const command = String(JSON.parse(encoded));

  return (skill: string) => {
    const input = JSON.stringify({ tool_name: 'Skill', tool_input: { skill } });

    return execFileSync('sh', ['-c', command], { input, encoding: 'utf8' });
  };
};

const stopping: Case = { ...plain, stopAt: ['investigate'] };

it('ends the session when the agent selects a skill the case stops at', () => {
  const hook = hookOf(stopping);

  expect(JSON.parse(hook('investigate'))).toMatchObject({ continue: false });
  expect(JSON.parse(hook('sakto:investigate'))).toMatchObject({ continue: false });
  expect(hook('catch-up')).toBe('');
  expect(harnessSettings(plain)).toBe('{"disableBundledSkills":true,"autoMemoryEnabled":false}');
});

const stoppedEvents = [
  { type: 'system', subtype: 'init', session_id: 's', skills: ['investigate'], model: 'observed' },
  {
    type: 'assistant',
    message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'investigate' } }] },
  },
  { type: 'result', subtype: 'error_during_execution', is_error: true, permission_denials: [] },
]
  .map((event) => JSON.stringify(event))
  .join('\n');

it.live('counts a turn stopped at its skill as complete and runs no later turn', () =>
  Effect.gen(function* () {
    const { run, launches } = yield* withAgent(() => reply(stoppedEvents));

    const result = yield* run(stopping);

    const outcomes = result.turns.map((turn) => [turn.status, turn.selected]);

    expect(launches).toHaveLength(1);
    expect(outcomes).toEqual([['completed', ['investigate']]]);
  }).pipe(Effect.scoped, Effect.provide(services)),
);
