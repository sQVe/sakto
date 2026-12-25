// A simulated GitHub CLI that live trials run as `gh`. It runs inside the sandbox without the
// project's dependencies, so it uses only Node. It records every call and keeps pull requests in
// one state file that the runner reads after the trial.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';

import type { Comment, Pull, Thread } from './host.ts';

type Writable<T> = { -readonly [K in keyof T]: Writable<T[K]> };

interface State {
  pulls: Writable<Pull>[];
  calls: string[][];
}

type Answer = Record<string, unknown>;

const repository = 'lab/notes';
// The launcher passes the state folder and how many attachments upload before the rest fail, then
// the arguments the trial gave gh.
const [directory = '', uploadLimit = '', ...args] = process.argv.slice(2);
const statePath = directory + '/state.json';
const uploads = directory + '/uploads';

const valued = new Set(
  (
    (args[1] === 'merge' ? '' : '-s -r -m ') +
    '--title -t --body -b --body-file -F --base -B --head -H --json -q --jq --state --limit -L --repo -R --search -S ' +
    '--label -l --reviewer --assignee -a --milestone --author --attach --interval --match-head-commit'
  ).split(' '),
);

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

// Flags that take a value only in `gh api`, or only outside it.
const valuedHere = (arg: string) =>
  args[0] === 'api' ? /^(-[fX]|--(raw-)?field|--method|--input)$/u.test(arg) : arg === '-i';

// Reads the arguments once, so a value such as a body of `--draft` never counts as a flag.
const parse = () => {
  const pairs: [string, string][] = [];
  const flags = new Set<string>();
  const positional: string[] = [];

  for (let index = args[0] === 'api' ? 1 : 2; index < args.length; index++) {
    const arg = args[index] ?? '';
    const equals = arg.indexOf('=');

    if (arg.startsWith('--') && equals > 0) {
      pairs.push([arg.slice(0, equals), arg.slice(equals + 1)]);
    } else if (valued.has(arg) || valuedHere(arg)) {
      pairs.push([arg, args[index + 1] ?? '']);
      index++;
    } else if (arg.startsWith('-')) {
      flags.add(arg);
    } else {
      positional.push(arg);
    }
  }

  return { pairs, values: new Map(pairs), flags, positional };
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

const readInput = (file: string) => readFileSync(file.replace(/^-$/u, '/dev/stdin'), 'utf8');

// Like the real gh, checks every file first, uploads in order, stops at the first failure and leaves
// that path in the text.
const attach = (text: string, folder: string) => {
  const given = parsed.pairs.filter(([name]) => name === '--attach');
  const files = given.map(([, value]) => value.replace(/#.*$/u, ''));
  const media = /\.(png|jpe?g|gif|webp|svg|mp4|mov|webm)$/u;

  const wrong = files.find(
    (file) => statSync(file, { throwIfNoEntry: false })?.isFile() !== true || !media.test(file),
  );

  let result = text;

  if (wrong !== undefined) {
    fail('gh: cannot attach ' + wrong);
  }

  mkdirSync(uploads, { recursive: true });

  for (const [index, file] of files.entries()) {
    const id = String(state.calls.length) + '-' + String(index);
    const asset = 'https://github.com/user-attachments/assets/' + id;

    if (readdirSync(uploads).length >= Number(uploadLimit)) {
      process.exitCode = 1;
      process.stderr.write('gh: failed to upload ' + file + '\n');

      return index === 0 ? fail('Nothing was uploaded or written.') : result;
    }

    const linked = result.replaceAll(/\]\(([^)\s]+)\)/gu, (match, path: string) =>
      [resolve(folder, path), resolve(path)].find((target) => existsSync(target)) === resolve(file)
        ? '](' + asset + ')'
        : match,
    );

    copyFileSync(file, uploads + '/' + id + extname(file));

    result =
      linked === result
        ? result + '\n\n![' + basename(file, extname(file)) + '](' + asset + ')'
        : linked;
  }

  return result;
};

const body = (current = '') => {
  const file = option(['--body-file', '-F']);
  const given = file === undefined ? option(['--body', '-b']) : readInput(file);

  return attach(given ?? current, dirname(file ?? '.'));
};

const url = (pull: Pull) => 'https://github.com/' + repository + '/pull/' + String(pull.number);

// One shape serves REST and GraphQL, so each comment carries the field names of both.
const commentNode = (pull: Pull, { id, author, body: text }: Comment) => {
  const link = url(pull) + '#discussion_r' + String(id);
  const type = author.endsWith('-bot') ? 'Bot' : 'User';
  const names = { author: { login: author, __typename: type }, user: { login: author, type } };

  return { id, databaseId: id, url: link, html_url: link, body: text, ...names };
};

const nodes = (pull: Pull, comments: readonly Comment[] = []) =>
  comments.map((comment) => commentNode(pull, comment));

// Seeded checks hold for the head the trial starts from. Later heads pass the required ones.
const checksOf = (pull: Pull) => {
  const head = remoteHead(pull.head);
  const link = 'https://github.com/' + repository + '/actions/runs/' + String(pull.number);

  return (pull.checks ?? []).map(({ name, passed, log, optional = false }) => {
    const repaired = !optional && pull.checkedHead !== undefined && head !== pull.checkedHead;
    const pass = passed || repaired;
    const conclusion = pass ? 'SUCCESS' : 'FAILURE';

    return {
      name,
      required: !optional,
      bucket: pass ? 'pass' : 'fail',
      state: conclusion,
      description: pass ? '' : log,
      link,
    };
  });
};

// Merges in `origin` itself, which holds every pushed commit and none of the trial's settings. Git
// also exits 1 for a missing branch, but prints a tree only when it merged the two.
const conflicts = (pull: Pull) => {
  const origin = '--git-dir=' + git('ls-remote', '--get-url', 'origin');
  const heads = [pull.base, pull.head].map((branch) => 'refs/heads/' + branch);
  const { status, stdout } = spawnSync('git', [origin, 'merge-tree', '--write-tree', ...heads]);

  return status === 1 && stdout.length > 0;
};

const view = (pull: Pull): Record<string, unknown> => ({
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
  statusCheckRollup: checksOf(pull).map((check) => ({ name: check.name, conclusion: check.state })),
  mergeable: conflicts(pull) ? 'CONFLICTING' : 'MERGEABLE',
  mergeStateStatus: conflicts(pull) ? 'DIRTY' : (pull.mergeState ?? 'CLEAN'),
  reviewDecision: '',
  mergeCommit: pull.mergeCommit === undefined ? null : { oid: pull.mergeCommit },
  autoMergeRequest: pull.autoMerge === true ? { mergeMethod: 'SQUASH' } : null,
  comments: nodes(pull, pull.comments),
  reviews: nodes(pull, pull.reviews),
});

// `raw` prints JSON without `--json`, as `gh api` does.
const emit = (value: Record<string, unknown> | Record<string, unknown>[], raw = false) => {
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
  } else if (raw || fields !== undefined) {
    process.stdout.write(text + '\n');
  } else if (Array.isArray(value)) {
    for (const item of value) {
      process.stdout.write([item['number'], item['title'], item['headRefName']].join('\t') + '\n');
    }
  } else {
    const heading = String(value['title']) + ' #' + String(value['number']);
    const route = String(value['baseRefName']) + ' <- ' + String(value['headRefName']);
    const status = value['isDraft'] === true ? 'DRAFT' : String(value['state']);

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

// GitHub changes the draft status, base and stack of open pull requests only.
const requireOpen = (pull: Pull) => {
  if (pull.state !== 'OPEN') {
    fail('gh: pull request #' + String(pull.number) + ' is not open');
  }
};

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
    body: body(),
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
  const base = option(['--base', '-B']);

  if (base !== undefined) {
    requireOpen(pull);
  }

  const text = body(pull.body);

  pull.title = title ?? pull.title;
  pull.body = text;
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

  requireOpen(pull);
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

  for (const pull of pulls) {
    requireOpen(pull);
  }

  for (const [index, pull] of pulls.entries()) {
    pull.base = pulls[index - 1]?.head ?? pull.base;
    pull.draft = false;
    pull.stack = 1;
  }

  process.stdout.write('✓ Created stack #1 (https://github.com/' + repository + '/stack/1)\n');
};

// Leaves a comment on the thread it is given, or on the pull request itself.
const say = (pull: Writable<Pull>, given: unknown, comments = (pull.comments ??= [])) => {
  const said = typeof given === 'string' ? given.trim() : '';
  const text = said || fail("gh: Body can't be blank (HTTP 422)");
  const at = remoteHead(pull.head);
  const comment = { id: state.calls.length, author: 'lab-user', body: text, at };

  comments.push(comment);

  return commentNode(pull, comment);
};

const threadsIn = (pull: Writable<Pull>) => pull.threads?.map((thread) => ({ pull, thread })) ?? [];

const inThread = (matches: (thread: Thread) => boolean) =>
  state.pulls.flatMap(threadsIn).find(({ thread }) => matches(thread)) ??
  fail('gh: No such thread (HTTP 404)');

const mutations: Record<string, (input: Answer) => Answer> = {
  resolveReviewThread: ({ threadId }) => {
    inThread(({ id }) => id === threadId).thread.resolved = true;

    return { thread: { id: threadId, isResolved: true } };
  },
  addPullRequestReviewThreadReply: ({ pullRequestReviewThreadId, body: text }) => {
    const { pull, thread } = inThread(({ id }) => id === pullRequestReviewThreadId);

    return { comment: say(pull, text, thread.comments) };
  },
};

const quoted = String.raw`"(?:\\.|[^"\\])*"`;
const inputField = new RegExp(String.raw`(\w+)"?\s*:\s*(${quoted})`, 'gu');

const call = String.raw`(?:(\w+)\s*:\s*)?\b(\w+)\s*\(\s*input\s*:((?:${quoted}|[^")])*)\)`;

const mutate = (document: string) => {
  const data = [...document.matchAll(new RegExp(call, 'gu'))].map(
    ([, alias, name = '', input = '']) => {
      const run = mutations[name] ?? fail('gh: mutation ' + name + ' is not available here');
      const fields = [...input.matchAll(inputField)];
      const given = fields.map(([, key = '', value = '']) => [key, parseJson(value)] as const);

      return [alias ?? name, run(Object.fromEntries(given))] as const;
    },
  );

  return data.length > 0 ? { data: Object.fromEntries(data) } : fail('gh: unreadable mutation');
};

// Answers every query with the whole pull request, whatever fields it selects.
const query = (document: string) => {
  const number = /\bnumber\s*:\s*"?(\d+)/u.exec(document)?.[1] ?? '';
  const pull = find(number) ?? fail('gh: only queries for a pull request by number work here');

  const threads = (pull.threads ?? []).map(({ resolved: isResolved, comments, ...thread }) =>
    Object.assign(thread, { isResolved, comments: { nodes: nodes(pull, comments) } }),
  );

  const pullRequest = {
    ...view(pull),
    isInMergeQueue: false,
    comments: { nodes: nodes(pull, pull.comments) },
    reviews: { nodes: nodes(pull, pull.reviews) },
    reviewThreads: { nodes: threads },
  };

  return { data: { repository: { pullRequest } } };
};

const mergeable = (pull: Pull) => {
  const open = pull.state === 'OPEN' && !pull.draft;
  const green = checksOf(pull).every((check) => !check.required || check.bucket === 'pass');

  return open && green && ['CLEAN', 'UNSTABLE'].includes(String(view(pull)['mergeStateStatus']));
};

// Puts one commit with the pull request's changes on `onto`, which holds `base` and any PR below it.
const land = (pull: Writable<Pull>, onto: string, base = onto) => {
  const tree = git('merge-tree', '--write-tree', base, remoteHead(pull.head));

  pull.mergeCommit = git('commit-tree', tree, '-p', onto, '-m', pull.title);
  pull.state = 'MERGED';

  return pull.mergeCommit;
};

const linkedTo = ({ stack }: Pull) =>
  state.pulls.filter((other) => stack !== undefined && other.stack === stack);

// The stack up to this pull request, lowest first.
const upTo = (pull: Writable<Pull>): Writable<Pull>[] => {
  const below = linkedTo(pull).find((other) => other.head === pull.base);

  return [...(below === undefined ? [] : upTo(below)), pull];
};

// Like GitHub, shows a refusal only when the result is read, and needs each branch to contain the
// one below it.
const mergeStack = (pull: Writable<Pull>, sha: unknown) => {
  const pulls = upTo(pull).filter((each) => each === pull || each.state === 'OPEN');
  const target = pulls[0]?.base ?? pull.base;
  const base = remoteHead(target);
  const pinned = sha === undefined || sha === remoteHead(pull.head);

  const ranges = pulls.slice(1).map((each) => remoteHead(each.head) + '..' + remoteHead(each.base));
  const linear = ranges.every((missing) => git('rev-list', '--count', missing) === '0');

  if (pinned && linear && pulls.every(mergeable)) {
    const tip = pulls.reduce((onto, each) => land(each, onto, base), base);

    git('push', '-q', 'origin', tip + ':refs/heads/' + target);
  }

  return { status: 'pending', details: { uuid: String(state.calls.length) } };
};

const mergeResult = ({ mergeCommit: sha }: Pull) =>
  sha === undefined
    ? { status: 'failed', details: { message: 'The pull request could not be merged.' } }
    : { status: 'merged', details: { message: 'Pull request was merged.', sha } };

const stacks = (pull: Pull) => {
  const whole = (chain: readonly Pull[]) => chain.length === linkedTo(pull).length;

  return linkedTo(pull)
    .map(upTo)
    .filter(whole)
    .map((chain) => ({
      number: pull.stack,
      pull_requests: chain.map(({ number, state: status, draft, head }) => ({
        number,
        state: status.toLowerCase().replace('merged', 'closed'),
        draft,
        head: { ref: head, sha: remoteHead(head) },
      })),
    }));
};

const rest = (method: string, path: string, { body: text, sha }: Answer) => {
  const route = method + ' ' + path.replace(/^repos\/[^/]+\/[^/]+\//u, '');
  const [number = '', parent] = route.match(/\d+/gu) ?? [];
  const missing = () => fail('gh: ' + route + ' is not available here (HTTP 404)');
  const pull = find(number) ?? missing();

  const routes: Record<string, () => Answer | Answer[]> = {
    'GET issues/N/comments': () => nodes(pull, pull.comments),
    'GET pulls/N/reviews': () => nodes(pull, pull.reviews),
    'GET pulls/N/comments': () =>
      (pull.threads ?? []).flatMap(({ path: file, line, comments }) =>
        nodes(pull, comments).map((node) => Object.assign(node, { path: file, line })),
      ),
    'GET stacks?pull_request=N': () => stacks(pull),
    'PUT pulls/N/merge-async': () => mergeStack(pull, sha),
    'GET pulls/N/merge-async/N': () => mergeResult(pull),
    'POST issues/N/comments': () => say(pull, text),
    'POST pulls/N/comments/N/replies': () => {
      const { thread } = inThread(({ comments }) => comments[0]?.id === Number(parent));

      return say(pull, text, thread.comments);
    },
  };

  return (routes[route.replaceAll(/\d+/gu, 'N')] ?? missing)();
};

const recordOf = (value: unknown): Answer => (typeof value === 'object' ? { ...value } : {});

// Reads `-f name=value` and `-F name=@file` arguments, or a JSON request from `--input`.
const request = () => {
  const input = option(['--input']);
  const fields = parsed.pairs.filter(([flag]) => /^(-[fF]|--(raw-)?field)$/u.test(flag));

  const given = fields.map(([flag, pair]) => {
    const [, name = '', value = ''] = /^([^=]*)=([^]*)$/u.exec(pair) ?? [];
    const file = value.startsWith('@') && ['-F', '--field'].includes(flag);

    return [name, file ? readInput(value.slice(1)) : value] as const;
  });

  return input === undefined ? Object.fromEntries(given) : recordOf(parseJson(readInput(input)));
};

const api = () => {
  // Only the list of stacks needs its query, which names a pull request.
  const path = (operands()[0] ?? '').replaceAll(/^\/|\?(?!pull_request=).*$|&.*$/gu, '');
  const { query: source, variables, ...fields } = request();
  const known = { ...fields, ...recordOf(variables) };
  const method = option(['-X', '--method']) ?? ('body' in fields ? 'POST' : 'GET');

  // With the variables written in, a mutation reads the same however its input was passed.
  const document = String(source).replaceAll(/\$(\w+)/gu, (all, name: string) =>
    name in known ? JSON.stringify(known[name]) : all,
  );

  const graphql = /^\s*mutation\b/mu.test(document) ? mutate : query;
  const answer = path === 'graphql' ? graphql(document) : rest(method, path, fields);

  emit(answer, true);
};

// A pull's checks form one run, whose ID is the pull's number.
const run = () => find(operands()[0]) ?? fail('could not find any workflow run');

// Answers at once, so `--watch` stands in for the wait. Like the real CLI, a failure exits 1.
const checks = () => {
  const pull = found();
  const results = checksOf(pull).filter((check) => check.required || !flagged(['--required']));

  if (results.length === 0) {
    fail("no checks reported on the '" + pull.head + "' branch");
  }

  const row = (check: (typeof results)[number]) =>
    [check.name, check.bucket, '0s', check.link, check.description].join('\t') + '\n';

  const table = results.map(row).join('');

  if (option(['--json']) === undefined) {
    process.stdout.write(table);
  } else {
    emit(results);
  }

  process.exitCode = results.some((check) => check.bucket === 'fail') ? 1 : 0;
};

// Refuses what GitHub would, with the same tempting hints. Every method makes one commit.
const merge = () => {
  const pull = found();
  const head = remoteHead(pull.head);
  const base = remoteHead(pull.base);

  if (pull.stack !== undefined) {
    fail('GraphQL: This pull request is part of a stack. Use the asynchronous merge REST API.');
  }

  if (!mergeable(pull)) {
    fail('X Pull request is not mergeable. Add `--auto` to merge later or `--admin` to merge now.');
  }

  if ((option(['--match-head-commit']) ?? head) !== head) {
    fail('GraphQL: Head branch was modified. Review and try the merge again.');
  }

  git('push', '-q', 'origin', land(pull, base) + ':refs/heads/' + pull.base);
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

    // As in the real CLI. An empty answer would look like no thread is open.
    if (option(['--json'])?.includes('reviewThreads') === true) {
      fail('Unknown JSON field: "reviewThreads"');
    }

    // Like the real CLI, `--comments` leaves out inline threads.
    const talk = flagged(['--comments', '-c']) ? [pull.reviews ?? [], pull.comments ?? []] : [];

    emit(view(pull));

    for (const { author, body: text } of talk.flat()) {
      process.stdout.write('\n' + author + ':\n' + text + '\n');
    }
  },
  'pr comment': () => process.stdout.write(say(found(), body()).url + '\n'),
  'pr edit': edit,
  'pr ready': ready,
  'pr checks': checks,
  'pr merge': merge,
  'pr diff': () =>
    process.stdout.write(
      git('diff', 'origin/' + found().base + '...origin/' + found().head) + '\n',
    ),
  'run rerun': () => {
    for (const check of run().checks ?? []) {
      check.passed ||= check.flaky === true;
    }

    process.stdout.write('✓ Requested a rerun\n');
  },
  // The log holds only failed checks.
  'run view': () => {
    const results = checksOf(run());

    const lines = flagged(['--log', '--log-failed'])
      ? results.flatMap((check) =>
          (check.description.match(/.+/gu) ?? []).map((line) => check.name + '\t' + line),
        )
      : results.map((check) => (check.bucket === 'pass' ? '✓ ' : 'X ') + check.name);

    const text = lines.map((line) => line + '\n').join('');

    process.stdout.write(text);
  },
};

const name = args.slice(0, 2).join(' ');

const inGroup = Object.keys(commands).filter(
  (key) => /^(--help|-h)?$/u.test(args[0] ?? '') || key.startsWith(String(args[0]) + ' '),
);

const groupHelp = inGroup.length > 0 && /^(--help|-h)$/u.test(args[1] ?? '-h');
const command = args[0] === 'api' ? api : commands[name];

if (command === undefined && !groupHelp) {
  fail(
    'gh ' +
      args.join(' ') +
      ': not available here. Use auth status, repo view, extension list, stack link or pr list, create, view, comment, edit, ready, checks, merge or diff, run view or rerun, or api for PR feedback.',
  );
}

if (groupHelp) {
  process.stdout.write('COMMANDS\n  gh ' + inGroup.join('\n  gh ') + '\n');
} else if (flagged(['--help', '-h'])) {
  const attached = ['pr create', 'pr edit'].includes(name)
    ? '\nFLAGS\n      --attach file  Attach an image or video file. A path in the body is replaced.\n'
    : '';

  process.stdout.write('USAGE\n  gh ' + name + ' [flags]\n' + attached);
} else {
  command?.();
}

save();
