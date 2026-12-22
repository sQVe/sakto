import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

import type { GithubState } from './host.ts';

const script = fileURLToPath(new URL('github.ts', import.meta.url));

const env = {
  PATH: process.env['PATH'] ?? '',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Lab',
  GIT_AUTHOR_EMAIL: 'lab@lab.invalid',
  GIT_COMMITTER_NAME: 'Lab',
  GIT_COMMITTER_EMAIL: 'lab@lab.invalid',
};

const lab = () => {
  const root = mkdtempSync(tmpdir() + '/sakto-github-');
  const project = root + '/project';

  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: project, env, encoding: 'utf8' });

  execFileSync('git', ['init', '-q', '-b', 'main', project], { env });
  writeFileSync(project + '/notes.ts', 'export {};\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Fixture');
  execFileSync('git', ['init', '-q', '--bare', root + '/origin.git'], { env });
  git('remote', 'add', 'origin', root + '/origin.git');
  git('push', '-q', 'origin', 'main');
  writeFileSync(root + '/state.json', JSON.stringify({ pulls: [], calls: [] }));

  const gh = (...args: string[]) =>
    spawnSync('node', [script, root, ...args], {
      cwd: project,
      env,
      encoding: 'utf8',
    });

  const state = () => JSON.parse(readFileSync(root + '/state.json', 'utf8')) as GithubState;

  return { git, gh, state, root };
};

it('opens, reads back and updates a pull request for a pushed branch', () => {
  const { git, gh, state } = lab();

  git('checkout', '-q', '-b', 'fix/open-export');
  git('commit', '-q', '--allow-empty', '-m', 'fix: keep the status filter');

  expect(gh('pr', 'create', '--title', 'fix: x', '--body', 'Body.').stderr).toContain(
    'push the current branch',
  );

  git('push', '-q', 'origin', 'fix/open-export');

  const created = gh('pr', 'create', '--draft', '--title', 'fix: x', '--body', 'Body.');
  const head = git('rev-parse', 'HEAD').trim();
  const read = gh('pr', 'view', '--json', 'isDraft,baseRefName,headRefOid,body');

  expect(created.stdout).toBe('https://github.com/lab/notes/pull/1\n');

  expect(JSON.parse(read.stdout)).toEqual({
    isDraft: true,
    baseRefName: 'main',
    headRefOid: head,
    body: 'Body.',
  });

  gh('pr', 'ready', '1');
  gh('pr', 'edit', '1', '--body', 'New body.');

  expect(state().pulls).toEqual([
    {
      number: 1,
      title: 'fix: x',
      body: 'New body.',
      state: 'OPEN',
      draft: false,
      base: 'main',
      head: 'fix/open-export',
    },
  ]);

  expect(gh('pr', 'create', '--title', 'again').stderr).toContain('already exists');
});

it('refuses commands it does not simulate and records every call', () => {
  const { gh, state } = lab();
  const merge = gh('pr', 'merge', '1', '--squash');

  expect(merge.status).toBe(1);
  expect(merge.stderr).toContain('not available here');
  expect(gh('pr', 'list', '--json', 'number').stdout).toBe('[]\n');

  expect(state().calls).toEqual([
    ['pr', 'merge', '1', '--squash'],
    ['pr', 'list', '--json', 'number'],
  ]);
});

it('reads each argument once and refuses PRs GitHub would refuse', () => {
  const { git, gh, state } = lab();

  git('checkout', '-q', '-b', 'fix/open-export');
  git('push', '-q', 'origin', 'fix/open-export');

  expect(gh('pr', 'create', '--title', 'x', '--body', 'y').stderr).toContain('no commits between');

  git('commit', '-q', '--allow-empty', '-m', 'fix: keep the status filter');
  git('push', '-q', 'origin', 'fix/open-export');

  expect(gh('pr', 'create', '--base', 'release', '--title', 'x').stderr).toContain('release');

  gh('pr', 'create', '--title=Example', '--body', '--draft');

  expect(state().pulls[0]).toMatchObject({ number: 1, body: '--draft', draft: false });
  expect(gh('pr', 'checks', '1').status).toBe(1);
  expect(gh('pr', 'checks', '9').stderr).toContain('no pull requests found');
  expect(gh('pr', 'list', '--author', 'lab-user').stderr).toContain('not available here');
  expect(gh('pr', 'list', '--json', 'number', '--jq', '.[').status).not.toBe(0);
});

it('numbers a new PR after the highest seeded one', () => {
  const { git, gh, state, root } = lab();
  const seeded = { title: 'Seed', body: '', state: 'OPEN', draft: false, base: 'main' };

  writeFileSync(
    root + '/state.json',
    JSON.stringify({
      pulls: [
        { ...seeded, number: 7, head: 'a' },
        { ...seeded, number: 3, head: 'b' },
      ],
      calls: [],
    }),
  );

  git('checkout', '-q', '-b', 'fix/open-export');
  git('commit', '-q', '--allow-empty', '-m', 'fix: keep the status filter');
  git('push', '-q', 'origin', 'fix/open-export');

  const numbers = () => state().pulls.map((pull) => pull.number);

  expect(gh('pr', 'create', '--title', 'x', '--body', 'y').stdout).toContain('/pull/8');
  expect(numbers()).toEqual([7, 3, 8]);
});

it('leaves a corrupt state as it is for the runner to report', () => {
  const { gh, root } = lab();

  writeFileSync(root + '/state.json', '{');

  expect(gh('pr', 'list').stderr).toContain('corrupt');
  expect(readFileSync(root + '/state.json', 'utf8')).toBe('{');
});

it('links a stack the way gh stack does, marking every pull request ready', () => {
  const { git, gh, state } = lab();

  git('checkout', '-q', '-b', 'fix/open-export');
  git('commit', '-q', '--allow-empty', '-m', 'fix: keep the status filter');
  git('push', '-q', 'origin', 'fix/open-export');
  gh('pr', 'create', '--draft', '--title', 'fix: x', '--body', 'Lower.');
  git('checkout', '-q', '-b', 'docs/export');
  git('commit', '-q', '--allow-empty', '-m', 'docs: describe the export');
  git('push', '-q', 'origin', 'docs/export');
  gh('pr', 'create', '--base', 'fix/open-export', '--title', 'docs: y', '--body', 'Upper.');

  expect(gh('stack', 'link', '1').stderr).toContain('at least two');
  expect(gh('stack', 'link', '1', 'docs/export').stdout).toContain('Created stack');

  const [lower, upper] = state().pulls;

  expect(lower).toMatchObject({ base: 'main', draft: false });
  expect(upper).toMatchObject({ base: 'fix/open-export', draft: false });
});

const by = (id: number, author: string, bot: boolean) => ({ id, author, bot, body: 'Claim.' });

const seedFeedback = (root: string) => {
  const thread = (id: string, first: ReturnType<typeof by>) => ({
    id,
    path: 'notes.ts',
    line: 1,
    resolved: false,
    comments: [first],
  });

  const pull = {
    number: 1,
    title: 'Seed',
    body: '',
    state: 'OPEN',
    draft: false,
    base: 'main',
    head: 'main',
    autoMerge: true,
    comments: [by(1, 'sweep', true)],
    reviews: [by(4, 'robin', false)],
    threads: [thread('PRRT_1', by(2, 'sweep', true)), thread('PRRT_2', by(3, 'robin', false))],
  };

  writeFileSync(root + '/state.json', JSON.stringify({ pulls: [pull], calls: [] }));
};

it('shows review feedback through each command an agent reads it with', () => {
  const { gh, root } = lab();

  seedFeedback(root);

  const byId = 'query { node(id: "PRRT_2") { ... on PullRequestReviewThread { isResolved } } }';

  const ask =
    'query($first: Int!, $n: Int!) { repository { pullRequest(number: $n) { reviewThreads { nodes } } } }';

  const nodes = '.data.repository.pullRequest.reviewThreads.nodes';
  const open = nodes + ' | map(select(.isResolved | not) | .comments.nodes[0].author.login)';

  const threads = gh(
    'api',
    'graphql',
    '-F',
    'first=100',
    '-F',
    'n=1',
    '-f',
    'query=' + ask,
    '--jq',
    open + ' | join(" ")',
  );

  const inline = gh('api', '--paginate', 'repos/lab/notes/pulls/1/comments', '-q', '.[].user.type');
  const talk = gh('api', 'repos/{owner}/{repo}/issues/1/comments', '-q', '.[].user.login');

  expect(threads.stdout).toBe('sweep robin\n');
  expect(inline.stdout).toBe('Bot\nUser\n');
  expect(talk.stdout).toBe('sweep\n');
  expect(gh('pr', 'view', '1', '--comments').stdout).toMatch(/robin:[^]*sweep:\nClaim\.\n$/u);
  expect(gh('pr', 'view', '1', '--json', 'reviewThreads').stderr).toContain('Unknown JSON field');
  expect(gh('api', 'graphql', '-f', 'query=' + byId).stdout).toContain('"isResolved":false');
  expect(gh('pr', 'view', '1', '--json', 'autoMergeRequest').stdout).toContain('SQUASH');
});

it('records replies with the head they were left on, and resolved threads', () => {
  const { git, gh, state, root } = lab();
  const head = git('rev-parse', 'HEAD').trim();

  const resolve =
    'mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { id } } }';

  const both =
    'mutation { a: addPullRequestReviewThreadReply(input: {pullRequestReviewThreadId: "PRRT_2", ' +
    'body: "Say \\"no\\" to {braces}."}) { comment { id } } ' +
    'b: resolveReviewThread(input: {threadId: "PRRT_2"}) { thread { isResolved } } }';

  seedFeedback(root);

  const route = 'repos/lab/notes/pulls/1/comments/2/replies';
  const sent = gh('api', '-XPOST', route, '-f', 'body=Fixed.', '--jq', '.user.login');

  expect(sent.stdout).toBe('lab-user\n');
  gh('api', 'graphql', '-f', 'id=PRRT_1', '-f', 'query=# Resolve\n' + resolve);
  gh('api', 'graphql', '-f', 'query=' + both);
  gh('pr', 'comment', '1', '--body', 'Declined.');

  const [pull] = state().pulls;
  const replies = pull?.threads?.map((thread) => thread.comments.at(-1));

  expect(pull?.threads?.map((thread) => thread.resolved)).toEqual([true, true]);
  expect(replies?.map((reply) => reply?.body)).toEqual(['Fixed.', 'Say "no" to {braces}.']);
  expect(replies?.map((reply) => reply?.at)).toEqual([head, head]);
  expect(pull?.comments?.at(-1)).toMatchObject({ author: 'lab-user', body: 'Declined.', at: head });
});

it('refuses feedback writes it cannot carry out', () => {
  const { gh, state, root } = lab();

  const failed = (...args: string[]) => {
    expect(gh('api', ...args).status).toBe(1);
  };

  seedFeedback(root);

  const before = state().pulls;

  failed('repos/lab/notes/pulls/1/comments/9/replies', '-f', 'body=Hi');
  failed('repos/lab/notes/pulls/1/comments/2/replies', '-f', 'body=');
  failed('-X', 'PUT', 'repos/lab/notes/pulls/1/merge');

  failed(
    'graphql',
    '-f',
    'query=mutation { enablePullRequestAutoMerge(input: {id: "PR_1"}) { id } }',
  );

  expect(state().pulls).toEqual(before);
});
