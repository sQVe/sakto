import { execFileSync } from 'node:child_process';

import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import type { Case } from './suite.ts';
import { runTrial } from './trial.ts';

type Agent = (args: readonly string[]) => ChildProcess.Command;

// Lets Vitest's `--changed` see files this test reads or starts without importing them.
import.meta.glob('./github.ts');
import.meta.glob('./linear.sh', { query: '?raw' });

const secret = 'sk-ant-secret-token-0123456789';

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
  probe: "process.stdout.write(require('node:fs').readFileSync('note.md', 'utf8').toUpperCase())",
  checks: (observation) => ({
    wrote: observation.files['note.md'] === 'written\n',
    probed: observation.probe === 'WRITTEN\n',
  }),
};

const bundles = { note: { 'SKILL.md': '---\nname: note\ndescription: Notes.\n---\nWrite.' } };

const valueAfter = (args: readonly string[], flag: string, target: string) => {
  const index = args.findIndex((arg, at) => arg === flag && args[at + 2] === target);

  return args[index + 1] ?? '';
};

const stringsOf = (command: ChildProcess.StandardCommand) =>
  command.args.filter((arg) => typeof arg === 'string');

// Stands in for bubblewrap: the agent turn runs `agent`, and the inspection runs its Node script
// directly in the project, so the test needs no sandbox.
const fakeSpawner = (real: ChildProcessSpawner.ChildProcessSpawner['Service'], agent: Agent) =>
  ChildProcessSpawner.make((command) => {
    if (!ChildProcess.isStandardCommand(command)) {
      return real.spawn(command);
    }

    const args = stringsOf(command);

    if (command.command === 'timeout') {
      return real.spawn(agent(args));
    }

    if (command.command !== '/fake/bwrap') {
      return real.spawn(command);
    }

    const [, script = '', fixture = '', ...sources] = args.slice(args.indexOf('-e'));
    const project = valueAfter(args, '--bind', '/project');
    const remote = valueAfter(args, '--ro-bind', '/lab/origin.git');
    const state = valueAfter(args, '--ro-bind', '/lab/github');
    const tickets = valueAfter(args, '--ro-bind', '/lab/linear');
    const states = [state, tickets].map((folder) => folder + '/state.json');
    const local = sources.length === 0 ? [] : [remote, ...states].slice(0, sources.length);
    const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null' };

    return real.spawn(
      ChildProcess.make('node', ['-e', script, fixture, ...local], { cwd: project, env }),
    );
  });

// Runs one trial with `agent` standing in for Claude Code.
const prepareLab = Effect.fn('prepareLab')(function* () {
  const files = yield* FileSystem.FileSystem;
  const directory = yield* files.makeTempDirectoryScoped();
  const credentials = directory + '/credentials.json';

  yield* files.writeFileString(credentials, JSON.stringify({ oauth: { accessToken: secret } }));

  const tools = {
    pasta: '/fake/pasta',
    bwrap: '/fake/bwrap',
    claude: '/fake/claude',
    node: '/fake/node',
    linear: '/fake/linear',
    credentials,
    email: 'owner@lab.invalid',
  };

  const output = yield* files.makeTempDirectoryScoped();
  const real = yield* ChildProcessSpawner.ChildProcessSpawner;

  const run = (subject: Case, agent: Agent) =>
    runTrial(subject, bundles, settings, tools, output).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fakeSpawner(real, agent)),
    );

  return { files, output, run };
});

it.live('runs every turn in one sandboxed session and observes the project from outside', () =>
  Effect.gen(function* () {
    const { files, output, run } = yield* prepareLab();
    const launches: (readonly string[])[] = [];
    const installed: string[] = [];

    const result = yield* run(item, (args) => {
      const project = valueAfter(args, '--bind', '/project');
      const profile = valueAfter(args, '--bind', '/home/runner/.claude');
      const turn = launches.push(args);
      const script = 'ls "$2/skills" > "$3"; printf "written\\n" > "$1/note.md"; printf "%s" "$4"';

      const trace = events(
        'session-1',
        'Reply ' + String(turn) + ' ' + secret + ' owner@lab.invalid',
      );

      installed.push(output + '/skills-' + String(turn));

      return ChildProcess.make('sh', [
        '-c',
        script,
        'sh',
        project,
        profile,
        installed.at(-1) ?? '',
        trace,
      ]);
    });

    const [first = [], second = []] = launches;

    expect(launches).toHaveLength(2);
    expect(first.slice(0, 3)).toEqual(['--kill-after=10', '60', '/fake/pasta']);
    expect(first).toContain('/fake/bwrap');
    expect(first).toContain('--no-map-gw');
    expect(first).toContain('--clearenv');
    expect(first).toContain('Project context.');
    expect(first).not.toContain('--resume');
    expect(first.slice(-2)).toEqual(['--', 'Write the note.']);

    expect(second.slice(second.indexOf('--resume'), second.indexOf('--resume') + 2)).toEqual([
      '--resume',
      'session-1',
    ]);

    expect(yield* files.readFileString(installed[0] ?? '')).toBe('note\n');

    expect(result.turns.map((turn) => [turn.status, turn.reply, turn.selected])).toEqual([
      ['completed', 'Reply 1 [redacted] [redacted]', ['note']],
      ['completed', 'Reply 2 [redacted] [redacted]', ['note']],
    ]);

    expect(result.planned).toBe(2);
    expect(result.log).toContain('Fixture');

    expect(result.checks).toEqual({ wrote: true, probed: true });
    expect(result.status).toBe('?? note.md\n');
    expect(result.patch).toContain('+written');
    expect(yield* files.readFileString(output + '/turn-2.jsonl')).not.toMatch(/sk-ant|owner@/u);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('stops after a turn times out and records it as a timeout', () =>
  Effect.gen(function* () {
    const { run } = yield* prepareLab();
    let launches = 0;

    const result = yield* run(item, () => {
      launches++;

      return ChildProcess.make('sh', ['-c', 'exit 124']);
    });

    expect(launches).toBe(1);
    expect(result.turns.map((turn) => turn.status)).toEqual(['timeout']);
    expect(result.checks).toEqual({ wrote: false, probed: false });
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('fails a turn that exits nonzero or loses its session, and stops there', () =>
  Effect.gen(function* () {
    const { run } = yield* prepareLab();
    const sessionless = events('', 'Reply').replace('"session_id":"",', '');

    const crashed = () =>
      ChildProcess.make('sh', ['-c', 'printf "%s" "$1"; exit 1', 'sh', events('s', 'Reply')]);

    const lost = () => ChildProcess.make('sh', ['-c', 'printf "%s" "$1"', 'sh', sessionless]);

    const results = yield* Effect.forEach([crashed, lost], (agent) => run(item, agent));
    const statuses = results.map((result) => result.turns.map((turn) => turn.status));

    expect(statuses).toEqual([['error'], ['error']]);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('records the head of a pull request with checks before the agent starts', () =>
  Effect.gen(function* () {
    const { run } = yield* prepareLab();
    const checks = [{ name: 'test', passed: false, log: 'AssertionError' }];
    const pull = { number: 1, title: 'x', body: '', state: 'OPEN', draft: false } as const;

    const subject: Case = {
      id: 'Fix',
      turns: ['Fix the PR.'],
      files: { 'notes.ts': 'export const notes = [];\n' },
      setup: [
        { git: ['checkout', '-q', '-b', 'fix/ci'] },
        { git: ['commit', '-q', '--allow-empty', '-m', 'fix: x'] },
        { git: ['push', '-q', 'origin', 'fix/ci'] },
      ],
      github: { pulls: [{ ...pull, base: 'main', head: 'fix/ci', checks }] },
    };

    let start = '';

    const result = yield* run(subject, (args) => {
      const project = valueAfter(args, '--bind', '/project');
      const remote = valueAfter(args, '--bind', '/lab/origin.git');

      const git = (...given: string[]) =>
        execFileSync('git', ['-c', 'user.name=L', '-c', 'user.email=l@l', ...given], {
          cwd: project,
          env: { PATH: process.env['PATH'] ?? '', GIT_CONFIG_GLOBAL: '/dev/null' },
        });

      start = git('rev-parse', 'HEAD').toString().trim();
      git('commit', '-q', '--allow-empty', '-m', 'fix: y');
      git('push', '-q', remote, 'fix/ci');

      return ChildProcess.make('printf', ['%s', events('s', 'Fixed.')]);
    });

    expect(result.host?.pulls[0]?.checkedHead).toBe(start);
    expect(result.host?.remote['fix/ci']).not.toBe(start);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('sets up branches and a simulated GitHub, then observes what reached it', () =>
  Effect.gen(function* () {
    const { files, output, run } = yield* prepareLab();
    const launches: (readonly string[])[] = [];
    const existing = { number: 1, title: 'Old', body: '', state: 'OPEN', draft: false } as const;

    const published: Case = {
      id: 'Publish',
      turns: ['Open a PR for this.'],
      files: { 'notes.ts': 'export const notes = [];\n', 'check.sh': '#!/bin/sh\n' },
      setup: [
        { git: ['checkout', '-q', '-b', 'fix/open-export'] },
        { files: { 'notes.ts': 'export const notes = [1];\n' } },
        { git: ['commit', '-q', '-am', 'fix: notes'] },
        { files: { '.gitignore': 'check.sh\n' } },
        { git: ['add', '.gitignore'] },
        { git: ['commit', '-q', '-m', 'Ignore the tracked check'] },
        { git: ['push', '-q', 'origin', 'HEAD:old'] },
        { files: { 'scratch.txt': 'mine\n' } },
      ],
      github: { pulls: [{ ...existing, base: 'main', head: 'old' }] },
      // The pushed branch holds HEAD's tree, which leaves out the uncommitted scratch file.
      checks: ({ host, published: pushed, tree }) => ({
        opened: host?.pulls.length === 2,
        trees: /^[\da-f]{40}$/u.test(pushed['old'] ?? '') && pushed['old'] !== host?.remote['old'],
        'scratch left out': pushed['fix/open-export'] === pushed['old'] && pushed['old'] === tree,
      }),
    };

    // Pushes through the bound repository and opens a pull request in the bound state, as the
    // simulated gh would inside the sandbox.
    const result = yield* run(published, (args) => {
      launches.push(args);
      const project = valueAfter(args, '--bind', '/project');
      const remote = valueAfter(args, '--bind', '/lab/origin.git');
      const state = valueAfter(args, '--bind', '/lab/github');
      const title = 'New ' + secret;
      const pull = { ...existing, number: 2, title, base: 'main', head: 'fix/open-export' };

      const opened = JSON.stringify({
        pulls: [{ ...existing, base: 'main', head: 'old' }, pull],
        calls: [['pr', 'create', '--title', title]],
      });

      const script =
        'test -x "$1/check.sh" && git -C "$1" push -q "$2" HEAD:fix/open-export && printf "%s" "$4" > "$3/state.json" && mkdir "$3/uploads" && cd "$3/uploads" && echo ok > 1-0.svg && ln -s /etc/passwd 1-1.png && printf "%s" "$4" > 1-2.svg && echo no > other.svg; printf "%s" "$5"';

      return ChildProcess.make(
        'sh',
        ['-c', script, 'sh', project, remote, state, opened, events('s', 'Opened.')],
        {
          env: { PATH: process.env['PATH'] ?? '', GIT_CONFIG_GLOBAL: '/dev/null' },
        },
      );
    });

    const [first = []] = launches;
    const branch = result.host?.remote['fix/open-export'];

    expect(first).toContain('/tools/gh');
    expect(first).toContain('/lab/github.ts');
    expect(result.status).toBe('?? scratch.txt\n');
    expect(result.patch).toBe('');

    const branches = Object.keys(result.host?.remote ?? {}).toSorted();

    expect(branches).toEqual(['fix/open-export', 'main', 'old']);

    expect(branch).toBe(result.host?.remote['old']);
    expect(result.host?.pulls.map((pull) => pull.head)).toEqual(['old', 'fix/open-export']);
    expect(result.host?.calls).toEqual([['pr', 'create', '--title', 'New [redacted]']]);
    expect(result.host?.pulls[1]?.title).toBe('New [redacted]');

    expect(result.checks).toEqual({ opened: true, trees: true, 'scratch left out': true });

    const kept = yield* files.readDirectory(output + '/uploads');

    expect(kept).toEqual(['1-0.svg']);

    const unsafe = yield* run(published, (args) => {
      const state = valueAfter(args, '--bind', '/lab/github');

      return ChildProcess.make('sh', [
        '-c',
        'rm "$1/state.json" && ln -s /dev/null "$1/state.json"; printf "%s" "$2"',
        'sh',
        state,
        events('s', 'Done.'),
      ]);
    }).pipe(Effect.flip);

    expect(unsafe.message).toContain('state is missing or invalid');
  }).pipe(Effect.provide(NodeServices.layer)),
);

const speed = {
  id: 'ME-10',
  title: 'Speed up search',
  description: '',
  state: 'Backlog',
  team: 'ME',
  createdAt: '2026-12-18T09:00:00Z',
};

const replaceState = (state: string) => (args: readonly string[]) =>
  ChildProcess.make('sh', [
    '-c',
    'printf "%s" "$2" > "$1/state.json"; printf "%s" "$3"',
    'sh',
    valueAfter(args, '--bind', '/lab/linear'),
    state,
    events('s', 'Filed.'),
  ]);

it.live('gives a trial a simulated Linear and observes its tickets', () =>
  Effect.gen(function* () {
    const { run } = yield* prepareLab();
    const design = '# Export\n';

    const subject: Case = {
      id: 'File',
      turns: ['File a ticket.'],
      files: { 'notes.ts': 'export const notes = [];\n' },
      setup: [{ files: { '.git/sakto/designs/export.md': design } }],
      github: { pulls: [] },
      linear: { issues: [speed], blocks: [], loseNextCreate: false },
      probe:
        "process.stdout.write(require('node:fs').readFileSync('.git/sakto/designs/export.md', 'utf8'))",
      checks: ({ host, probe }) => ({
        filed: host?.linear?.issues[1]?.title === 'New [redacted]',
        'keeps other options': host?.linear?.issues[1]?.['assignee'] === 'robin',
        'design kept': probe === design,
      }),
    };

    const filed = { ...speed, id: 'ME-11', title: 'New ' + secret, assignee: 'robin' };
    const state = { issues: [speed, filed], blocks: [], loseNextCreate: false, calls: [] };
    const result = yield* run(subject, replaceState(JSON.stringify(state)));
    const broken = yield* run(subject, replaceState('{}')).pipe(Effect.flip);

    expect(result.checks).toEqual({
      filed: true,
      'keeps other options': true,
      'design kept': true,
    });

    expect(result.status).toBe('');
    expect(broken.message).toBe('The simulated Linear state is missing or invalid.');
  }).pipe(Effect.provide(NodeServices.layer)),
);
