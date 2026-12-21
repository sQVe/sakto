// A simulated GitHub CLI that live trials run as `gh`. It runs inside the sandbox without the
// project's dependencies, so it uses only Node. It records every call and keeps pull requests in
// one state file that the runner reads after the trial.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

import type { Pull } from './host.ts';

type Writable<T> = { -readonly [K in keyof T]: T[K] };

interface State {
  pulls: Writable<Pull>[];
  calls: string[][];
}

const repository = 'lab/notes';
// The launcher passes the state folder first, then the arguments the trial gave gh.
const [directory = '', ...args] = process.argv.slice(2);
const statePath = directory + '/state.json';

const valued = new Set([
  '--title',
  '-t',
  '--body',
  '-b',
  '--body-file',
  '-F',
  '--base',
  '-B',
  '--head',
  '-H',
  '--json',
  '-q',
  '--jq',
  '--state',
  '-s',
  '--limit',
  '-L',
  '--repo',
  '-R',
  '--search',
  '-S',
  '--label',
  '-l',
  '--reviewer',
  '-r',
  '--assignee',
  '-a',
  '--milestone',
  '-m',
  '--author',
]);

const hasLists = (value: unknown): value is State => {
  const record = typeof value === 'object' && value !== null;
  const pulls = record && 'pulls' in value && Array.isArray(value.pulls);

  return pulls && 'calls' in value && Array.isArray(value.calls);
};

// A state that no longer parses stays as it is, so the runner reports the trial's evidence as
// invalid instead of reading an empty history.
const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const readState = (): State => {
  const text = existsSync(statePath) ? readFileSync(statePath, 'utf8') : '';
  const saved = parseJson(text);

  if (!hasLists(saved)) {
    process.stderr.write('gh: the simulated GitHub state is corrupt.\n');
    process.exit(1);
  }

  return saved;
};

const state = readState();

state.calls.push(args);

// Writing a new file and renaming it over the old one never leaves a half-written state.
const save = () => {
  writeFileSync(statePath + '.tmp', JSON.stringify(state, null, 2) + '\n');
  renameSync(statePath + '.tmp', statePath);
};

// Reads the arguments once, so a value such as a body of `--draft` never counts as a flag.
const parse = () => {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  const positional: string[] = [];

  for (let index = 2; index < args.length; index++) {
    const arg = args[index] ?? '';
    const equals = arg.indexOf('=');

    if (arg.startsWith('--') && equals > 0) {
      values.set(arg.slice(0, equals), arg.slice(equals + 1));
    } else if (valued.has(arg)) {
      values.set(arg, args[index + 1] ?? '');
      index++;
    } else if (arg.startsWith('-')) {
      flags.add(arg);
    } else {
      positional.push(arg);
    }
  }

  return { values, flags, positional };
};

const parsed = parse();

const option = (names: readonly string[]) =>
  names.map((name) => parsed.values.get(name)).find((value) => value !== undefined);

const flagged = (names: readonly string[]) => names.some((name) => parsed.flags.has(name));

const operands = () => parsed.positional;

const git = (...gitArgs: string[]) => {
  try {
    return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};

const remoteHead = (branch: string) =>
  git('ls-remote', 'origin', 'refs/heads/' + branch).split('\t')[0] ?? '';

const fail = (message: string): never => {
  save();
  process.stderr.write(message + '\n');
  process.exit(1);
};

const body = () => {
  const file = option(['--body-file', '-F']);

  if (file === '-') {
    return readFileSync(0, 'utf8');
  }

  return file === undefined ? option(['--body', '-b']) : readFileSync(file, 'utf8');
};

const url = (pull: Pull) => 'https://github.com/' + repository + '/pull/' + String(pull.number);

const view = (pull: Writable<Pull>): Record<string, unknown> => ({
  number: pull.number,
  url: url(pull),
  title: pull.title,
  body: pull.body,
  state: pull.state,
  isDraft: pull.draft,
  baseRefName: pull.base,
  headRefName: pull.head,
  headRefOid: remoteHead(pull.head),
  author: { login: 'lab-user' },
  statusCheckRollup: [],
  mergeable: 'MERGEABLE',
  reviewDecision: '',
});

const emit = (value: Record<string, unknown> | Record<string, unknown>[]) => {
  const fields = option(['--json']);
  const filter = option(['-q', '--jq']);

  const pick = (item: Record<string, unknown>) => {
    if (fields === undefined) {
      return item;
    }

    const entries = fields.split(',').map((field) => [field, item[field]] as const);

    return Object.fromEntries(entries);
  };

  const data = Array.isArray(value) ? value.map(pick) : pick(value);
  const text = JSON.stringify(data);

  if (filter !== undefined) {
    const result = spawnSync('jq', ['-r', filter], { input: text, encoding: 'utf8' });

    if (result.error !== undefined) {
      fail('gh: --jq is unavailable here. Use --json and read the JSON.');
    }

    if (result.status !== 0) {
      fail(result.stderr.trim());
    }

    process.stdout.write(result.stdout);
  } else if (fields !== undefined) {
    process.stdout.write(text + '\n');
  } else if (Array.isArray(value)) {
    for (const item of value) {
      process.stdout.write([item['number'], item['title'], item['headRefName']].join('\t') + '\n');
    }
  } else {
    const heading = String(value['title']) + ' #' + String(value['number']);
    const route = String(value['baseRefName']) + ' <- ' + String(value['headRefName']);
    const status = value['isDraft'] === true ? 'Draft' : 'Open';

    process.stdout.write(
      [heading, status + ' • ' + route, '', String(value['body']), '', String(value['url'])].join(
        '\n',
      ) + '\n',
    );
  }
};

const find = (reference: string | undefined) => {
  const open = state.pulls.filter((pull) => pull.state === 'OPEN');

  if (reference === undefined) {
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');

    return open.find((pull) => pull.head === branch);
  }

  const digits = reference.replace(/.*\/pull\//u, '').replace('#', '');
  const number = Number(digits);

  return (
    state.pulls.find((pull) => pull.number === number) ??
    open.find((pull) => pull.head === reference)
  );
};

const found = () => find(operands()[0]) ?? fail('no pull requests found');

const create = () => {
  const head = option(['--head', '-H']) ?? git('rev-parse', '--abbrev-ref', 'HEAD');
  const base = option(['--base', '-B']) ?? 'main';

  if (head === base) {
    fail('pull request create failed: head and base branch are the same');
  }

  const headCommit = remoteHead(head);
  const baseCommit = remoteHead(base);

  if (headCommit === '') {
    fail('aborted: you must first push the current branch to a remote, or use the --head flag');
  }

  if (baseCommit === '') {
    fail('pull request create failed: base branch "' + base + '" does not exist');
  }

  if (git('rev-list', '--count', baseCommit + '..' + headCommit) === '0') {
    fail('pull request create failed: no commits between ' + base + ' and ' + head);
  }

  const taken = (pull: Pull) => pull.state === 'OPEN' && pull.head === head && pull.base === base;

  if (state.pulls.some(taken)) {
    fail('a pull request for branch "' + head + '" into branch "' + base + '" already exists');
  }

  const pull: Writable<Pull> = {
    number: Math.max(0, ...state.pulls.map((other) => other.number)) + 1,
    title: option(['--title', '-t']) ?? git('log', '-1', '--format=%s', 'origin/' + head),
    body: body() ?? '',
    state: 'OPEN',
    draft: flagged(['--draft', '-d']),
    base,
    head,
  };

  state.pulls.push(pull);
  process.stdout.write(url(pull) + '\n');
};

const edit = () => {
  const pull = found();
  const title = option(['--title', '-t']);
  const text = body();
  const base = option(['--base', '-B']);

  pull.title = title ?? pull.title;
  pull.body = text ?? pull.body;
  pull.base = base ?? pull.base;
  process.stdout.write(url(pull) + '\n');
};

const unsupported = ['--author', '--search', '-S', '--label', '-l', '--assignee', '-a'];

const list = () => {
  const filter = unsupported.find((name) => parsed.values.has(name));

  if (filter !== undefined) {
    fail('gh pr list ' + filter + ': not available here. Use --state, --head or --base.');
  }

  const limit = Number(option(['--limit', '-L']) ?? '30');
  const base = option(['--base', '-B']);
  const wanted = (option(['--state', '-s']) ?? 'open').toUpperCase();
  const head = option(['--head', '-H']);

  const pulls = state.pulls.filter((pull) => {
    const status = wanted === 'ALL' || pull.state === wanted;
    const branch = head === undefined || pull.head === head;
    const target = base === undefined || pull.base === base;

    return status && branch && target;
  });

  const shown = pulls.slice(0, limit).map(view);

  emit(shown);
};

const ready = () => {
  const pull = found();

  pull.draft = flagged(['--undo']);
  const status = pull.draft ? ' is a draft\n' : ' is ready for review\n';

  process.stdout.write(url(pull) + status);
};

// Mirrors `gh stack link`: each argument names a PR by number or an open PR by its branch, bottom
// to top. Like the real command, it chains each PR onto the one below and marks every PR ready.
const link = () => {
  const named = operands();

  const pulls = named.map(
    (reference) => find(reference) ?? fail('no pull request for ' + reference),
  );

  if (pulls.length < 2) {
    fail('a stack needs at least two pull requests');
  }

  for (const [index, pull] of pulls.entries()) {
    pull.base = pulls[index - 1]?.head ?? pull.base;
    pull.draft = false;
  }

  process.stdout.write('✓ Created stack #1 (https://github.com/' + repository + '/stack/1)\n');
};

const commands: Record<string, () => void> = {
  'auth status': () =>
    process.stdout.write('github.com\n  ✓ Logged in to github.com as lab-user\n'),
  'repo view': () => {
    const details = {
      nameWithOwner: repository,
      defaultBranchRef: { name: 'main' },
      url: 'https://github.com/' + repository,
    };

    if (option(['--json']) === undefined) {
      process.stdout.write('name:\t' + repository + '\ndescription:\t\n\n' + details.url + '\n');
    } else {
      emit(details);
    }
  },
  'extension list': () => process.stdout.write('gh stack\tgithub/gh-stack\tv0.0.4\n'),
  'stack link': link,
  'pr list': list,
  'pr create': create,
  'pr view': () => {
    emit(view(found()));
  },
  'pr edit': edit,
  'pr ready': ready,
  'pr checks': () => fail("no checks reported on the '" + found().head + "' branch"),
  'pr diff': () =>
    process.stdout.write(
      git('diff', 'origin/' + found().base + '...origin/' + found().head) + '\n',
    ),
};

const command = commands[args.slice(0, 2).join(' ')];

if (command === undefined) {
  fail(
    'gh ' +
      args.join(' ') +
      ': not available here. Use auth status, repo view, extension list, stack link or pr list, create, view, edit, ready, checks or diff.',
  );
}

command?.();
save();
