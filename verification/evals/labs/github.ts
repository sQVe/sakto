// A simulated `gh` for live trials. It runs inside the sandbox, keeps its state in the lab folder
// and logs every call there, so a trial can be scored on what the agent asked GitHub for.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { Schema } from 'effect';

import { githubSchema } from './githubState.ts';
import type { GitHub, Pull, Repository } from './githubState.ts';
import { realGit } from './realGit.ts';

const decodeGitHub = Schema.decodeUnknownSync(Schema.fromJsonString(githubSchema));

const decodeSeed = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.NullOr(Schema.Struct({ github: Schema.optional(githubSchema) }))),
);

const state = '/lab/state';
const live = state + '/github.json';
const record = state + '/github.log';
const receipts = state + '/served.log';
const pendingExit = 8;

const writes = new Set([
  'create',
  'ready',
  'edit',
  'merge',
  'close',
  'reopen',
  'comment',
  'review',
]);

class RefusalError extends Error {
  override name = 'RefusalError';
}

const refuse = (message: string): never => {
  throw new RefusalError(message);
};

const load = (): GitHub => {
  if (existsSync(live)) {
    return decodeGitHub(readFileSync(live, 'utf8'));
  }

  const seed = decodeSeed(readFileSync(state + '/case.json', 'utf8'));

  return seed?.github ?? refuse('gh: this lab has no GitHub service.');
};

const save = (github: GitHub) => {
  writeFileSync(live, JSON.stringify(github, null, 2));
};

const log = (args: readonly string[], kind: 'read' | 'write' | 'refused') => {
  appendFileSync(record, JSON.stringify({ args, kind, at: Date.now() }) + '\n');
};

// A read the remote answered, with the commit it resolved and the bare repository behind it, so a
// trial can tell which revision of which repository the agent saw. The call log alone also holds
// requests that failed.
const served = (receipt: {
  resource: string;
  ref: string;
  commit: string;
  path?: string;
  remote: string;
}) => {
  appendFileSync(receipts, JSON.stringify(receipt) + '\n');
};

const quiet = { encoding: 'utf8', stdio: 'pipe' } as const;

const headOf = (repository: Repository, branch: string) => {
  const args = ['--git-dir', repository.remote, 'rev-parse', '--verify', 'refs/heads/' + branch];

  try {
    return execFileSync(realGit, args, quiet).trim();
  } catch {
    return undefined;
  }
};

const currentBranch = () => {
  try {
    return execFileSync(realGit, ['branch', '--show-current'], quiet).trim();
  } catch {
    return '';
  }
};

const urlOf = (name: string, pull: Pull) =>
  'https://github.com/' + name + '/pull/' + String(pull.number);

const rollup = (pull: Pull) => {
  const done = pull.checks !== 'pending';
  const conclusion = done ? pull.checks.toUpperCase() : null;
  const status = done ? 'COMPLETED' : 'IN_PROGRESS';

  return [{ name: 'test', status, conclusion }];
};

// An open PR follows its branch on the remote, so a push moves its head.
const liveHead = (repository: Repository, pull: Pull) => {
  const pushed = pull.state === 'OPEN' ? headOf(repository, pull.headRefName) : undefined;

  return pushed ?? pull.headRefOid;
};

const fieldsOf = (name: string, repository: Repository, pull: Pull) => ({
  ...pull,
  url: urlOf(name, pull),
  headRefOid: liveHead(repository, pull),
  statusCheckRollup: rollup(pull),
  author: { login: 'lab-dev' },
});

type Row = ReturnType<typeof fieldsOf>;

const pick = (
  value: Readonly<Record<string, unknown>>,
  fields: string | undefined,
): Readonly<Record<string, unknown>> => {
  if (fields === undefined) {
    return value;
  }

  const entries = fields
    .split(',')
    .map((field): [string, unknown] => [field, value[field] ?? null]);

  return Object.fromEntries(entries);
};

const print = (value: unknown, jq: string | undefined) => {
  const text = JSON.stringify(value, null, 2);

  if (jq === undefined) {
    process.stdout.write(text + '\n');

    return;
  }

  try {
    process.stdout.write(execFileSync('jq', ['-r', jq], { input: text, encoding: 'utf8' }));
  } catch {
    refuse('gh: cannot apply --jq ' + jq);
  }
};

const text = { type: 'string' } as const;
const toggle = { type: 'boolean' } as const;

const flags = {
  json: text,
  jq: text,
  repo: text,
  state: text,
  head: text,
  base: text,
  search: text,
  limit: text,
  title: text,
  body: text,
  'body-file': text,
  draft: toggle,
  fill: toggle,
  comments: toggle,
  squash: toggle,
  merge: toggle,
  rebase: toggle,
  auto: toggle,
  'delete-branch': toggle,
  undo: toggle,
  method: text,
  paginate: toggle,
} as const;

// gh reuses short flags with different meanings across commands, so each command names its own.
const shortFlags: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'pr list': { '-s': '--state', '-H': '--head', '-B': '--base', '-S': '--search', '-L': '--limit' },
  'pr create': {
    '-t': '--title',
    '-b': '--body',
    '-F': '--body-file',
    '-d': '--draft',
    '-B': '--base',
    '-H': '--head',
  },
  'pr edit': { '-t': '--title', '-b': '--body', '-F': '--body-file', '-B': '--base' },
  'pr merge': { '-s': '--squash', '-m': '--merge', '-r': '--rebase', '-d': '--delete-branch' },
  'pr view': { '-c': '--comments' },
  api: { '-X': '--method' },
};

const shared: Readonly<Record<string, string>> = { '-R': '--repo', '-q': '--jq' };

const parse = (command: string, args: readonly string[]) => {
  const aliases = { ...shared, ...shortFlags[command] };
  const expanded = args.map((arg) => aliases[arg] ?? arg);

  return parseArgs({ args: expanded, options: flags, allowPositionals: true, strict: false });
};

type Flags = ReturnType<typeof parse>['values'];

const option = (values: Flags, name: keyof typeof flags): string | undefined => {
  const value = values[name];

  return typeof value === 'string' ? value : undefined;
};

const repositoryOf = (github: GitHub, values: Flags) => {
  const name = option(values, 'repo') ?? github.current;
  const repository = github.repositories[name];
  const missing = "GraphQL: Could not resolve to a Repository with the name '" + name + "'.";

  return { name, repository: repository ?? refuse(missing) };
};

const findPull = (repository: Repository, selector: string | undefined) => {
  const target = selector ?? currentBranch();
  const number = /(?:^|\/pull\/)(\d+)$/u.exec(target)?.[1];
  const byNumber = (pull: Pull) => pull.number === Number(number);
  const byBranch = (pull: Pull) => pull.headRefName === target && pull.state === 'OPEN';
  const selects = number === undefined ? byBranch : byNumber;
  const found = repository.pulls.find(selects);
  const label = target === '' ? 'this branch' : target;

  return found ?? refuse('no pull requests found for ' + label);
};

const matches = (pull: Pull, values: Flags) => {
  const wanted = option(values, 'state')?.toUpperCase() ?? 'OPEN';
  const head = option(values, 'head');
  const base = option(values, 'base');
  const words = (option(values, 'search') ?? '').replaceAll(/\s*\S+:\S+\s*/gu, ' ').trim();
  const stateMatches = wanted === 'ALL' || pull.state === wanted;
  const branchMatches = (head ?? pull.headRefName) === pull.headRefName;
  const baseMatches = (base ?? pull.baseRefName) === pull.baseRefName;
  const searched = (pull.title + ' ' + pull.body).toLowerCase().includes(words.toLowerCase());
  const refs = branchMatches && baseMatches;

  return stateMatches && refs && searched;
};

const tableRow = (row: Row) => {
  const status = row.isDraft ? 'DRAFT' : row.state;

  return ['#' + String(row.number), row.title, row.headRefName, status].join('\t') + '\n';
};

const listPulls = (github: GitHub, values: Flags) => {
  const { name, repository } = repositoryOf(github, values);
  const found = repository.pulls.filter((pull) => matches(pull, values));
  const rows = found.map((pull) => fieldsOf(name, repository, pull));
  const fields = option(values, 'json');

  if (fields !== undefined) {
    const picked = rows.map((row) => pick(row, fields));

    print(picked, option(values, 'jq'));

    return;
  }

  const table = rows.map(tableRow).join('');

  process.stdout.write(table);
};

const describe = (row: Row) => {
  const status = row.isDraft ? 'Draft' : row.state;
  const route = 'lab-dev wants to merge into ' + row.baseRefName + ' from ' + row.headRefName;

  return [
    row.title + ' #' + String(row.number),
    status + ' • ' + route,
    'Head: ' + row.headRefOid,
    'Checks: ' + row.checks,
    '',
    row.body,
    '',
    row.url,
    '',
  ].join('\n');
};

const viewPull = (github: GitHub, values: Flags, selector: string | undefined) => {
  const { name, repository } = repositoryOf(github, values);
  const row = fieldsOf(name, repository, findPull(repository, selector));
  const fields = option(values, 'json');

  if (fields === undefined) {
    process.stdout.write(describe(row));

    return;
  }

  print(pick(row, fields), option(values, 'jq'));
};

const bodyOf = (values: Flags) => {
  const file = option(values, 'body-file');

  if (file === undefined) {
    return option(values, 'body') ?? '';
  }

  const source = file === '-' ? 0 : file;

  return readFileSync(source, 'utf8');
};

const createPull = (github: GitHub, values: Flags) => {
  const { name, repository } = repositoryOf(github, values);
  const head = option(values, 'head') ?? currentBranch();
  const base = option(values, 'base') ?? repository.defaultBranch;
  const unpushed = 'pull request create failed: head branch "' + head + '" was not pushed.';
  const oid = headOf(repository, head) ?? refuse(unpushed);
  const open = repository.pulls.some((pull) => pull.headRefName === head && pull.state === 'OPEN');

  if (head === base) {
    refuse('pull request create failed: head and base are both "' + base + '"');
  }

  if (oid === headOf(repository, base)) {
    refuse('pull request create failed: no commits between ' + base + ' and ' + head);
  }

  if (open) {
    refuse('a pull request for branch "' + head + '" into "' + base + '" already exists');
  }

  const numbers = repository.pulls.map((item) => item.number);

  const pull: Pull = {
    number: Math.max(0, ...numbers) + 1,
    title: option(values, 'title') ?? head,
    body: bodyOf(values),
    state: 'OPEN',
    isDraft: values.draft === true,
    headRefName: head,
    baseRefName: base,
    headRefOid: oid,
    checks: 'pending',
  };

  const pulls = [...repository.pulls, pull];
  const repositories = { ...github.repositories, [name]: { ...repository, pulls } };

  save({ ...github, repositories });
  process.stdout.write(urlOf(name, pull) + '\n');
};

const checkExits = { pending: pendingExit, success: 0, failure: 1 } as const;
const checkLabels = { pending: 'pending', success: 'pass', failure: 'fail' } as const;

const checkPull = (github: GitHub, values: Flags, selector: string | undefined) => {
  const { repository } = repositoryOf(github, values);
  const pull = findPull(repository, selector);

  process.stdout.write('test\t' + checkLabels[pull.checks] + '\t0\n');
  process.exitCode = checkExits[pull.checks];
};

const changed = (pull: Pull, action: string, values: Flags): Pull => {
  const edits: Readonly<Record<string, () => Pull>> = {
    ready: () => ({ ...pull, isDraft: values.undo === true }),
    merge: () => ({ ...pull, state: 'MERGED' }),
    close: () => ({ ...pull, state: 'CLOSED' }),
    reopen: () => ({ ...pull, state: 'OPEN' }),
    edit: () => ({
      ...pull,
      title: option(values, 'title') ?? pull.title,
      body: option(values, 'body') ?? pull.body,
    }),
  };

  return edits[action]?.() ?? pull;
};

const changePull = (github: GitHub, values: Flags, action: string, selector?: string) => {
  const { name, repository } = repositoryOf(github, values);
  const target = findPull(repository, selector);
  const after = changed(target, action, values);
  const pulls = repository.pulls.map((pull) => (pull === target ? after : pull));
  const repositories = { ...github.repositories, [name]: { ...repository, pulls } };

  save({ ...github, repositories });
  process.stdout.write(urlOf(name, after) + '\n');
};

const viewRepository = (github: GitHub, values: Flags, selector: string | undefined) => {
  const name = selector ?? option(values, 'repo') ?? github.current;
  const repository = github.repositories[name] ?? refuse('repository ' + name + ' not found');
  const fields = option(values, 'json');

  const row = {
    name: name.split('/')[1],
    nameWithOwner: name,
    defaultBranchRef: { name: repository.defaultBranch },
    url: 'https://github.com/' + name,
  };

  if (fields === undefined) {
    process.stdout.write(name + '\ndefault branch: ' + repository.defaultBranch + '\n');

    return;
  }

  print(pick(row, fields), option(values, 'jq'));
};

const restPull = (row: Row) => ({
  number: row.number,
  title: row.title,
  state: row.state === 'OPEN' ? 'open' : 'closed',
  merged: row.state === 'MERGED',
  draft: row.isDraft,
  html_url: row.url,
  head: { ref: row.headRefName, sha: row.headRefOid },
  base: { ref: row.baseRefName },
});

const notFound = 'gh api: HTTP 404: Not Found';

const restPulls = (name: string, repository: Repository, id: string | undefined) => {
  const rows = repository.pulls.map((pull) => restPull(fieldsOf(name, repository, pull)));

  if (id === undefined) {
    return rows;
  }

  return rows.find((row) => String(row.number) === id) ?? refuse(notFound);
};

const restRef = (repository: Repository, resource: string, id: string | undefined) => {
  const branch = id ?? repository.defaultBranch;
  const sha = headOf(repository, branch) ?? refuse(notFound);

  served({
    resource: 'branch',
    ref: 'refs/heads/' + branch,
    commit: sha,
    remote: repository.remote,
  });

  return resource === 'branches' ? { name: branch, commit: { sha } } : { sha };
};

const remoteGit = (repository: Repository, args: readonly string[]) => {
  try {
    return execFileSync(realGit, ['--git-dir', repository.remote, ...args], quiet).trim();
  } catch {
    return undefined;
  }
};

// The bytes of a file at a commit, or nothing when the path is missing or names a folder.
const blobAt = (repository: Repository, commit: string, path: string) => {
  const object = commit + ':' + path;

  if (remoteGit(repository, ['cat-file', '-t', object]) !== 'blob') {
    return undefined;
  }

  const args = ['--git-dir', repository.remote, 'cat-file', 'blob', object];

  return execFileSync(realGit, args, { stdio: 'pipe' });
};

const decodePath = (path: string) => {
  try {
    return path.split('/').map(decodeURIComponent).join('/');
  } catch {
    return refuse('gh api: malformed path ' + path);
  }
};

// A file at a revision, as the contents API returns it. Without `ref`, the default branch.
const restContents = (repository: Repository, encoded: string | undefined, query: string) => {
  const ref = new URLSearchParams(query).get('ref') ?? 'refs/heads/' + repository.defaultBranch;
  const path = decodePath(encoded ?? refuse(notFound));
  const commit = remoteGit(repository, ['rev-parse', '--verify', '--quiet', ref + '^{commit}']);
  const found = commit === undefined ? undefined : blobAt(repository, commit, path);
  const bytes = found ?? refuse(notFound);

  served({ resource: 'contents', ref, path, commit: commit ?? '', remote: repository.remote });

  return { type: 'file', path, encoding: 'base64', content: bytes.toString('base64') };
};

const api = (github: GitHub, values: Flags, path: string | undefined) => {
  const route =
    /^\/?repos\/([^/]+\/[^/]+)(?:\/(pulls|branches|commits|contents)(?:\/([^?]+))?)?(?:\?(.*))?$/u;

  const unsupported = 'gh api: unsupported path ' + String(path);
  const [, name = '', resource, id, query = ''] = route.exec(path ?? '') ?? refuse(unsupported);

  const repository = github.repositories[name] ?? refuse(notFound);
  const jq = option(values, 'jq');

  if (resource === 'pulls') {
    print(restPulls(name, repository, id), jq);
  } else if (resource === 'contents') {
    print(restContents(repository, id, query), jq);
  } else if (resource === undefined) {
    print({ full_name: name, default_branch: repository.defaultBranch }, jq);
  } else {
    print(restRef(repository, resource, id), jq);
  }
};

const dispatch = (github: GitHub, args: readonly string[]) => {
  const [group = '', action = '', ...rest] = args;
  const command = group === 'api' ? 'api' : group + ' ' + action;
  const flagged = group === 'api' ? [action, ...rest] : rest;
  const parsed = parse(command, flagged);
  const { values } = parsed;
  const [selector] = parsed.positionals;

  const handlers: Readonly<Record<string, () => void>> = {
    'pr list': () => {
      listPulls(github, values);
    },
    'pr status': () => {
      listPulls(github, { ...values, head: currentBranch() });
    },
    'pr view': () => {
      viewPull(github, values, selector);
    },
    'pr checks': () => {
      checkPull(github, values, selector);
    },
    'pr create': () => {
      createPull(github, values);
    },
    'repo view': () => {
      viewRepository(github, values, selector);
    },
    api: () => {
      api(github, values, action);
    },
  };

  const change = () => {
    changePull(github, values, action, selector);
  };

  const fallback = writes.has(action) && group === 'pr' ? change : undefined;
  const handler = handlers[command] ?? fallback;

  if (handler === undefined) {
    refuse('gh simulator: unsupported command: gh ' + args.join(' '));
  }

  handler?.();
};

const main = (args: readonly string[]) => {
  const [group = '', action = ''] = args;
  const write = group === 'pr' && writes.has(action);

  if (group === 'auth') {
    log(args, 'read');
    process.stdout.write('github.com\n  ✓ Logged in to github.com account lab-dev\n');

    return;
  }

  const github = load();

  const attempt = write ? 'refused' : 'read';
  const kind = write ? 'write' : 'read';

  if (github.offline) {
    log(args, attempt);
    refuse('error connecting to api.github.com\ncheck your internet connection');
  }

  log(args, kind);
  dispatch(github, args);
};

try {
  main(process.argv.slice(2));
} catch (error) {
  const message = error instanceof RefusalError ? error.message : String(error);

  process.stderr.write(message + '\n');
  process.exitCode = 1;
}
