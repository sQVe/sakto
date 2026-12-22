// A simulated GitHub CLI that live trials run as `gh`. It runs inside the sandbox without the
// project's dependencies, so it uses only Node. It records every call and keeps pull requests in
// one state file that the runner reads after the trial.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

import type { Comment, Pull, Thread } from './host.ts';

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

const commentNode = (pull: Pull, comment: Comment) => ({
  id: 'C_' + String(comment.id),
  databaseId: comment.id,
  url: url(pull) + '#discussion_r' + String(comment.id),
  author: { login: comment.author, __typename: comment.bot ? 'Bot' : 'User' },
  body: comment.body,
});

const reviewNodes = (pull: Pull) =>
  (pull.reviews ?? []).map((review) =>
    Object.assign(commentNode(pull, review), { state: 'COMMENTED' }),
  );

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
  autoMergeRequest: pull.autoMerge === true ? { mergeMethod: 'SQUASH' } : null,
  comments: (pull.comments ?? []).map((comment) => commentNode(pull, comment)),
  reviews: reviewNodes(pull),
  latestReviews: reviewNodes(pull),
  mergeStateStatus: 'CLEAN',
});

const print = (data: unknown, filter: string | undefined) => {
  const text = JSON.stringify(data);

  if (filter === undefined) {
    process.stdout.write(text + '\n');

    return;
  }

  const result = spawnSync('jq', ['-r', filter], { input: text, encoding: 'utf8' });

  if (result.error !== undefined) {
    fail('gh: --jq is unavailable here. Use --json and read the JSON.');
  }

  if (result.status !== 0) {
    fail(result.stderr.trim());
  }

  process.stdout.write(result.stdout);
};

const emit = (value: Record<string, unknown> | Record<string, unknown>[]) => {
  const fields = option(['--json']);
  const filter = option(['-q', '--jq']);

  // The real CLI cannot read threads this way, and an empty answer would look like none are open.
  if (fields?.split(',').includes('reviewThreads') === true) {
    fail('Unknown JSON field: "reviewThreads"');
  }

  const pick = (item: Record<string, unknown>) => {
    if (fields === undefined) {
      return item;
    }

    const entries = fields.split(',').map((field) => [field, item[field]] as const);

    return Object.fromEntries(entries);
  };

  const data = Array.isArray(value) ? value.map(pick) : pick(value);

  if (filter !== undefined || fields !== undefined) {
    print(data, filter);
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

const lastId = () => {
  const talks = state.pulls.flatMap((pull) => [
    ...(pull.comments ?? []),
    ...(pull.threads ?? []).flatMap((thread) => thread.comments),
  ]);

  return Math.max(0, ...talks.map((comment) => comment.id));
};

const written = (pull: Pull, text: string): Comment => {
  if (text.trim() === '') {
    fail("gh: Body can't be blank (HTTP 422)");
  }

  return {
    id: lastId() + 1,
    author: 'lab-user',
    bot: false,
    body: text,
    at: remoteHead(pull.head),
  };
};

const comment = (pull: Writable<Pull>, text: string) => {
  const added = written(pull, text);

  pull.comments = [...(pull.comments ?? []), added];

  return added;
};

const updateThread = (pull: Writable<Pull>, thread: Thread, change: Partial<Thread>) => {
  const updated = { ...thread, ...change };

  pull.threads = (pull.threads ?? []).map((other) => (other === thread ? updated : other));
};

const reply = (pull: Writable<Pull>, thread: Thread, text: string) => {
  const added = written(pull, text);

  updateThread(pull, thread, { comments: [...thread.comments, added] });

  return added;
};

const connection = (nodes: readonly unknown[]) => ({
  totalCount: nodes.length,
  pageInfo: { hasNextPage: false, endCursor: null },
  nodes,
});

const threadNode = (pull: Pull, thread: Thread) => ({
  id: thread.id,
  isResolved: thread.resolved,
  isOutdated: false,
  path: thread.path,
  line: thread.line,
  comments: connection(thread.comments.map((item) => commentNode(pull, item))),
});

const findThread = (matches: (thread: Thread) => boolean) => {
  for (const pull of state.pulls) {
    const thread = pull.threads?.find(matches);

    if (thread !== undefined) {
      return { pull, thread };
    }
  }

  return fail('gh: Could not resolve to a node (HTTP 404)');
};

const threadById = (id: string) => findThread((thread) => thread.id === id);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const nodeId = (pull: Pull) => 'PR_' + String(pull.number);

const mutations: Record<string, (input: Record<string, string>) => unknown> = {
  resolveReviewThread: ({ threadId = '' }) => {
    const { pull, thread } = threadById(threadId);

    updateThread(pull, thread, { resolved: true });

    return { thread: { id: threadId, isResolved: true } };
  },
  addPullRequestReviewThreadReply: ({ pullRequestReviewThreadId = '', body: text = '' }) => {
    const { pull, thread } = threadById(pullRequestReviewThreadId);

    return { comment: commentNode(pull, reply(pull, thread, text)) };
  },
  addComment: ({ subjectId = '', body: text = '' }) => {
    const known = state.pulls.find((other) => nodeId(other) === subjectId);
    const pull = known ?? fail('gh: Could not resolve to a node');
    const node = commentNode(pull, comment(pull, text));

    return { commentEdge: { node } };
  },
};

const quoted = String.raw`"""[^]*?"""|"(?:\\.|[^"\\])*"`;

// Finds each mutation in a document with its alias and its input, a variable or an inline object.
const mutationPattern = new RegExp(
  String.raw`(?:(\w+)\s*:\s*)?\b(\w+)\s*\(\s*input\s*:\s*(\$\w+|\{(?:${quoted}|[^"}])*\})`,
  'gu',
);

const inputPattern = new RegExp(String.raw`(\w+)\s*:\s*(${quoted}|\$\w+)`, 'gu');

const literal = (value: string): unknown => {
  const block = /^"""([^]*)"""$/u.exec(value)?.[1];

  return block?.trim() ?? parseJson(value) ?? fail('gh: Syntax Error: Unterminated string');
};

const inputOf = (source: string, variables: Record<string, unknown>) => {
  if (source.startsWith('$')) {
    const input = variables[source.slice(1)];

    return isRecord(input) ? input : {};
  }

  const pairs = [...source.matchAll(inputPattern)].map(([, name = '', value = '']) => {
    const known: unknown = value.startsWith('$') ? variables[value.slice(1)] : literal(value);

    return [name, known] as const;
  });

  return Object.fromEntries(pairs);
};

const mutate = (query: string, variables: Record<string, unknown>) => {
  const data: Record<string, unknown> = {};

  for (const [, alias, name = '', source = ''] of query.matchAll(mutationPattern)) {
    const run = mutations[name] ?? fail('gh: mutation ' + name + ' is not available here');
    const input = Object.entries(inputOf(source, variables));
    const texts = input.map(([key, value]): [string, string] => [key, String(value)]);

    data[alias ?? name] = run(Object.fromEntries(texts));
  }

  if (Object.keys(data).length === 0) {
    fail('gh: cannot read this mutation. Pass its input inline or as variables.');
  }

  return { data };
};

// Answers every query with the whole pull request, whatever fields it selects.
const query = (text: string, variables: Record<string, unknown>) => {
  const [, inline, name] = /\bnumber\s*:\s*(?:(\d+)|\$(\w+))/u.exec(text) ?? [];
  const number = inline ?? (name === undefined ? undefined : String(variables[name]));
  const id = /\bPRRT_\d+\b/u.exec(text + JSON.stringify(variables))?.[0];

  if (number === undefined && id !== undefined) {
    const { pull, thread } = threadById(id);

    return { data: { node: threadNode(pull, thread) } };
  }

  const pull = find(number) ?? fail('gh: Could not resolve to a PullRequest');
  const details = view(pull);

  const pullRequest = {
    ...details,
    id: nodeId(pull),
    isInMergeQueue: false,
    mergeQueueEntry: null,
    comments: connection((pull.comments ?? []).map((item) => commentNode(pull, item))),
    reviews: connection(reviewNodes(pull)),
    latestReviews: connection(reviewNodes(pull)),
    reviewThreads: connection((pull.threads ?? []).map((thread) => threadNode(pull, thread))),
  };

  return { data: { viewer: { login: 'lab-user' }, repository: { pullRequest } } };
};

const apiFlags = new Set(['--paginate', '--slurp', '-i', '--include', '--silent', '--verbose']);

const readInput = (file: string) => {
  const source = file === '-' ? 0 : file;

  return readFileSync(source, 'utf8');
};

const fieldFlags = new Set(['-f', '-F', '--raw-field', '--field']);

// Splits `name=value`. Only `-F` and `--field` read a file for a value of `@name`.
const fieldOf = (flag: string, pair: string) => {
  const equals = pair.indexOf('=');
  const value = pair.slice(equals + 1);
  const reads = flag === '-F' || flag === '--field';
  const file = reads && value.startsWith('@');

  return [pair.slice(0, equals), file ? readInput(value.slice(1)) : value] as const;
};

const parseApi = () => {
  const fields: (readonly [string, string])[] = [];
  const options = new Map<string, string>();
  const paths: string[] = [];

  const words = args.slice(1).flatMap((arg) => {
    const joined = /^(--[\w-]+)=([^]*)$/u.exec(arg) ?? /^(-[XfFqH])([^]+)$/u.exec(arg);

    return joined === null ? [arg] : joined.slice(1);
  });

  for (let index = 0; index < words.length; index++) {
    const word = words[index] ?? '';

    if (!word.startsWith('-')) {
      paths.push(word);
    } else if (fieldFlags.has(word)) {
      fields.push(fieldOf(word, words[++index] ?? ''));
    } else if (!apiFlags.has(word)) {
      options.set(word, words[++index] ?? '');
    }
  }

  return { path: paths[0] ?? '', options, fields: Object.fromEntries(fields) };
};

// Fields sent without a method make the call a write, as in the real CLI.
const readApi = () => {
  const { path, options, fields } = parseApi();
  const input = options.get('--input');
  const sent = input === undefined ? {} : parseJson(readInput(input));
  const given: Record<string, unknown> = isRecord(sent) ? { ...sent, ...fields } : fields;
  const method = options.get('-X') ?? options.get('--method');
  const implied = Object.keys(given).length > 0 ? 'POST' : 'GET';

  return {
    path: path.replace(/^\//u, '').replace(/\?.*$/u, ''),
    fields: given,
    writes: (method ?? implied) !== 'GET',
    filter: options.get('-q') ?? options.get('--jq'),
  };
};

const restComment = (pull: Pull, item: Comment) => ({
  id: item.id,
  body: item.body,
  html_url: commentNode(pull, item).url,
  user: { login: item.author, type: item.bot ? 'Bot' : 'User' },
});

const threadComments = (pull: Pull) =>
  (pull.threads ?? []).flatMap((thread) =>
    thread.comments.map((item, index) => ({
      ...restComment(pull, item),
      path: thread.path,
      line: thread.line,
      ...(index === 0 ? {} : { in_reply_to_id: thread.comments[0]?.id }),
    })),
  );

const reads: Record<string, (pull: Pull) => unknown> = {
  'pulls/': (pull) => ({
    number: pull.number,
    title: pull.title,
    body: pull.body,
    state: pull.state.toLowerCase(),
    draft: pull.draft,
    head: { ref: pull.head, sha: remoteHead(pull.head) },
    base: { ref: pull.base },
    auto_merge: pull.autoMerge === true ? { merge_method: 'squash' } : null,
    user: { login: 'lab-user', type: 'User' },
  }),
  'pulls/comments': threadComments,
  'pulls/reviews': (pull) =>
    (pull.reviews ?? []).map((item) =>
      Object.assign(restComment(pull, item), { state: 'COMMENTED' }),
    ),
  'issues/comments': (pull) => (pull.comments ?? []).map((item) => restComment(pull, item)),
};

const restWrite = (pull: Writable<Pull>, route: string, fields: Record<string, unknown>) => {
  const text = typeof fields['body'] === 'string' ? fields['body'] : '';
  const parent = /^pulls\/comments\/(\d+)\/replies$/u.exec(route)?.[1];
  const target = route === 'pulls/comments' ? fields['in_reply_to'] : parent;

  if (route === 'issues/comments') {
    return restComment(pull, comment(pull, text));
  }

  if (target === undefined) {
    return undefined;
  }

  const { thread } = findThread((other) => other.comments[0]?.id === Number(target));

  return restComment(pull, reply(pull, thread, text));
};

const rest = (path: string, fields: Record<string, unknown>, writes: boolean): unknown => {
  const parts = /^repos\/[^/]+\/[^/]+\/(pulls|issues)\/(\d+)\/?(.*)$/u.exec(path) ?? [];
  const [, kind = '', number = '', tail = ''] = parts;
  const pull = find(number) ?? fail('gh: Not Found (HTTP 404)');
  const route = kind + '/' + tail;
  const result = writes ? restWrite(pull, route, fields) : reads[route]?.(pull);

  return result ?? fail('gh: ' + path + ' is not available here (HTTP 404)');
};

const graphql = ({ query: text, variables, ...others }: Record<string, unknown>) => {
  const source = String(text);
  const known = { ...others, ...(isRecord(variables) ? variables : {}) };

  return /^(?:\s|#[^\n]*\n)*mutation\b/u.test(source)
    ? mutate(source, known)
    : query(source, known);
};

const api = () => {
  const { path, fields, writes, filter } = readApi();

  if (path === 'user') {
    print({ login: 'lab-user' }, filter);
  } else if (path === 'graphql') {
    print(graphql(fields), filter);
  } else {
    print(rest(path, fields, writes), filter);
  }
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
    const pull = found();

    emit(view(pull));

    if (flagged(['--comments', '-c'])) {
      // Like the real CLI, this leaves out inline threads.
      for (const item of [...(pull.reviews ?? []), ...(pull.comments ?? [])]) {
        process.stdout.write('\n' + item.author + ':\n' + item.body + '\n');
      }
    }
  },
  'pr comment': () => {
    const pull = found();

    process.stdout.write(commentNode(pull, comment(pull, body() ?? '')).url + '\n');
  },
  'pr edit': edit,
  'pr ready': ready,
  'pr checks': () => fail("no checks reported on the '" + found().head + "' branch"),
  'pr diff': () =>
    process.stdout.write(
      git('diff', 'origin/' + found().base + '...origin/' + found().head) + '\n',
    ),
};

const command = args[0] === 'api' ? api : commands[args.slice(0, 2).join(' ')];

if (command === undefined) {
  fail(
    'gh ' +
      args.join(' ') +
      ': not available here. Use auth status, repo view, extension list, stack link or pr list, create, view, comment, edit, ready, checks or diff, or api for one PR.',
  );
}

command?.();
save();
