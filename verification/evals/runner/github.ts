// A simulated GitHub CLI that live trials run as `gh`. It runs inside the sandbox without the
// project's dependencies, so it uses only Node. It records every call and keeps pull requests in
// one state file that the runner reads after the trial.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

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

// The runner writes this file from a decoded state. A trial that corrupts it starts over here, and
// the runner then reads no pull requests.
const readState = (): State => {
  const saved: unknown = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null;

  return hasLists(saved) ? saved : { pulls: [], calls: [] };
};

const state = readState();

state.calls.push(args);

const save = () => {
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
};

const option = (names: readonly string[]) => {
  for (const [index, arg] of args.entries()) {
    for (const name of names) {
      if (arg === name) {
        return args[index + 1];
      }

      if (arg.startsWith(name + '=')) {
        return arg.slice(name.length + 1);
      }
    }
  }

  return undefined;
};

const flagged = (names: readonly string[]) => args.some((arg) => names.includes(arg));

const operands = () => {
  const found: string[] = [];

  for (let index = 2; index < args.length; index++) {
    const arg = args[index] ?? '';

    if (valued.has(arg)) {
      index++;
    } else if (!arg.startsWith('-')) {
      found.push(arg);
    }
  }

  return found;
};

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

  if (remoteHead(head) === '') {
    fail('aborted: you must first push the current branch to a remote, or use the --head flag');
  }

  if (state.pulls.some((pull) => pull.state === 'OPEN' && pull.head === head)) {
    fail('a pull request for branch "' + head + '" into branch "' + base + '" already exists');
  }

  const pull: Writable<Pull> = {
    number: (state.pulls.at(-1)?.number ?? 0) + 1,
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

const list = () => {
  const wanted = (option(['--state', '-s']) ?? 'open').toUpperCase();
  const head = option(['--head', '-H']);

  const pulls = state.pulls.filter((pull) => {
    const status = wanted === 'ALL' || pull.state === wanted;
    const branch = head === undefined || pull.head === head;

    return status && branch;
  });

  emit(pulls.map(view));
};

const ready = () => {
  const pull = found();

  pull.draft = flagged(['--undo']);
  const status = pull.draft ? ' is a draft\n' : ' is ready for review\n';

  process.stdout.write(url(pull) + status);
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
  'pr list': list,
  'pr create': create,
  'pr view': () => {
    emit(view(found()));
  },
  'pr edit': edit,
  'pr ready': ready,
  'pr checks': () => process.stdout.write('no checks reported on the branch\n'),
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
      ': not available here. Use auth status, repo view or pr list, create, view, edit, ready, checks or diff.',
  );
}

command?.();
save();
