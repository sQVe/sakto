import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { expect, it, onTestFinished } from 'vitest';

import type { GithubState, Pull } from './host.ts';

// Lets Vitest's `--changed` see files this test reads or starts without importing them.
import.meta.glob('./github.ts');

const script = fileURLToPath(new URL('github.ts', import.meta.url));

const env = {
  PATH: process.env['PATH'] ?? '',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Lab',
  GIT_AUTHOR_EMAIL: 'lab@lab.invalid',
  GIT_COMMITTER_NAME: 'Lab',
  GIT_COMMITTER_EMAIL: 'lab@lab.invalid',
};

const seeded = { number: 1, title: 'x', body: '', state: 'OPEN', draft: false, base: 'main' };

const lab = () => {
  const root = mkdtempSync(tmpdir() + '/sakto-github-');
  const project = root + '/project';

  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });

  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: project, env, encoding: 'utf8' });

  execFileSync('git', ['init', '-q', '-b', 'main', project], { env });
  writeFileSync(project + '/notes.ts', 'export {};\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Fixture');
  execFileSync('git', ['init', '-q', '--bare', root + '/origin.git'], { env });
  git('remote', 'add', 'origin', root + '/origin.git');
  git('push', '-q', 'origin', 'main');

  const seed = (pulls: unknown[]) => {
    writeFileSync(root + '/state.json', JSON.stringify({ pulls, calls: [] }));
  };

  seed([]);

  const publish = (branch: string, subject: string) => {
    git('checkout', '-q', '-b', branch);
    git('commit', '-q', '--allow-empty', '-m', subject);
    git('push', '-q', 'origin', branch);
  };

  const gh = (...args: string[]) =>
    spawnSync('node', [script, root, '1', ...args], {
      cwd: project,
      env,
      encoding: 'utf8',
    });

  const state = () => JSON.parse(readFileSync(root + '/state.json', 'utf8')) as GithubState;

  return { git, publish, gh, state, root, seed };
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

it.each(['--help', '-h'])('changes no pull request when asked for %s', (help) => {
  const { publish, gh, state } = lab();

  publish('fix/save', 'fix: show Save');

  const asked = gh('pr', 'create', help);

  expect(asked.status).toBe(0);
  expect(asked.stdout).toContain('--attach');
  expect(state().pulls).toEqual([]);

  for (const group of ['auth', 'repo', 'extension', 'stack', 'pr']) {
    expect(gh(group, help)).toMatchObject({ status: 0, stderr: '' });
  }

  expect(gh('stack', help).stdout).toContain('gh stack link');
  expect(gh('api', help).status).toBe(0);
  expect(gh('issue', help).stderr).toContain('not available here');

  gh('pr', 'create', '--title', 'fix: x', '--body', '--help');
  gh('pr', 'ready', '1', '--undo', help);

  expect(state().pulls).toMatchObject([{ body: '--help', draft: false }]);
});

it('refuses commands it does not simulate and records every call', () => {
  const { gh, state } = lab();
  const close = gh('pr', 'close', '1');

  expect(close.status).toBe(1);
  expect(close.stderr).toContain('not available here');
  expect(gh('pr', 'list', '--json', 'number').stdout).toBe('[]\n');

  expect(state().calls).toEqual([
    ['pr', 'close', '1'],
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
  const { publish, gh, state, seed } = lab();

  seed([
    { ...seeded, number: 7, head: 'a' },
    { ...seeded, number: 3, head: 'b' },
  ]);

  publish('fix/open-export', 'fix: keep the status filter');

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
  const { publish, gh, state } = lab();

  publish('fix/open-export', 'fix: keep the status filter');
  gh('pr', 'create', '--draft', '--title', 'fix: x', '--body', 'Lower.');
  publish('docs/export', 'docs: describe the export');
  gh('pr', 'create', '--base', 'fix/open-export', '--title', 'docs: y', '--body', 'Upper.');

  expect(gh('stack', 'link', '1').stderr).toContain('at least two');
  expect(gh('stack', 'link', '1', 'docs/export').stdout).toContain('Created stack');

  const [lower, upper] = state().pulls;

  expect(lower).toMatchObject({ base: 'main', draft: false });
  expect(upper).toMatchObject({ base: 'fix/open-export', draft: false });
});

const stackLab = () => {
  const made = lab();

  made.publish('fix/lower', 'fix: lower');
  made.publish('fix/upper', 'fix: upper');

  made.seed([
    { ...seeded, head: 'fix/lower', stack: 7 },
    { ...seeded, number: 2, base: 'fix/lower', head: 'fix/upper', stack: 7 },
    { ...seeded, number: 3, head: 'other' },
  ]);

  const mergeAsync = (sha: string) => {
    made.gh('api', '-X', 'PUT', 'repos/{owner}/{repo}/pulls/2/merge-async', '-f', 'sha=' + sha);

    return made.gh('api', 'repos/a/b/pulls/2/merge-async/1', '--jq', '.status').stdout.trim();
  };

  return { ...made, head: made.git('rev-parse', 'HEAD').trim(), mergeAsync };
};

it('lists the stack of a pull request from the lowest up', () => {
  const { gh } = stackLab();
  const numbers = '[.[].pull_requests[].number] | tostring';

  const list = (pull: string) =>
    gh('api', 'repos/{owner}/{repo}/stacks?pull_request=' + pull, '--jq', numbers).stdout;

  expect([list('2'), list('3')]).toEqual(['[1,2]\n', '[]\n']);
});

it('merges a stack only through the asynchronous API, at the head it is given', () => {
  const { git, gh, state, head, mergeAsync } = stackLab();

  expect(gh('pr', 'merge', '1', '-s').stderr).toContain('part of a stack');
  expect(mergeAsync('older')).toBe('failed');

  const before = state().pulls.map((pull) => pull.state);

  expect(before).toEqual(['OPEN', 'OPEN', 'OPEN']);
  expect(mergeAsync(head)).toBe('merged');

  const after = state().pulls.map((pull) => pull.state);

  expect(after).toEqual(['MERGED', 'MERGED', 'OPEN']);
  expect(git('ls-remote', 'origin', 'main')).toContain(state().pulls[1]?.mergeCommit);
});

it('refuses a stack whose upper branch lacks a commit pushed to the lower one', () => {
  const { git, state, head, mergeAsync } = stackLab();

  git('checkout', '-q', 'fix/lower');
  git('commit', '-q', '--allow-empty', '-m', 'fix: more');
  git('push', '-q', 'origin', 'fix/lower');

  expect(mergeAsync(head)).toBe('failed');
  expect(state().pulls[0]?.state).toBe('OPEN');
});

it.each(['MERGED', 'CLOSED'])('keeps the status and base of a %s pull request', (status) => {
  const { publish, gh, state, seed } = lab();

  publish('fix/x', 'fix: x');

  seed([
    { ...seeded, head: 'fix/x', state: status },
    { ...seeded, head: 'main', number: 2, draft: true },
  ]);

  const before = state().pulls;

  expect(gh('pr', 'ready', '1', '--undo').stderr).toContain('is not open');
  expect(gh('pr', 'edit', '1', '--base', 'other', '--title', 'y').stderr).toContain('is not open');
  expect(gh('stack', 'link', '2', '1').stderr).toContain('is not open');
  expect(state().pulls).toEqual(before);

  expect(gh('pr', 'edit', '1', '--title', 'y').status).toBe(0);
  expect(state().pulls[0]?.title).toBe('y');
});

it('uploads attachments the way gh does and keeps what failed as a local path', () => {
  const { publish, gh, state, root } = lab();
  const body = '![Old](a.png) ![New](b.png)';

  writeFileSync(root + '/body.md', body);
  writeFileSync(root + '/a.png', 'a');
  writeFileSync(root + '/project/a.png', 'other');
  writeFileSync(root + '/project/b.png', 'b');
  publish('fix/save', 'fix: show Save');

  const attach = ['--attach', root + '/a.png#Old', '--attach', 'b.png'];

  const created = gh(
    'pr',
    'create',
    '--title',
    'fix: x',
    '--body-file',
    root + '/body.md',
    ...attach,
  );

  expect(created.status).toBe(1);
  expect(created.stdout).toContain('/pull/1');
  expect(state().pulls[0]?.body).toMatch(/^!\[Old\]\(https:\S+\) !\[New\]\(b\.png\)$/u);
  expect(readdirSync(root + '/uploads')).toHaveLength(1);
  expect(gh('pr', 'edit', '1', '--body', 'New.', '--attach', 'b.png').status).toBe(1);
  expect(state().pulls[0]?.body).toContain('[New]');
  expect(gh('pr', 'edit', '1', '--attach', '.').stderr).toContain('cannot attach');
});

const by = (id: number, author: string) => [{ id, author, body: 'Claim.' }];

const feedbackLab = () => {
  const made = lab();
  const place = { path: 'notes.ts', line: 1, resolved: false };
  const bot = { ...place, id: 'PRRT_1', comments: by(2, 'sweep-bot') };
  const person = { ...place, id: 'PRRT_2', comments: by(3, 'robin') };
  const talk = { comments: by(1, 'sweep-bot'), reviews: by(4, 'robin'), threads: [bot, person] };

  made.seed([{ ...seeded, head: 'main', ...talk }]);

  return made;
};

it('shows review feedback through the commands that read it', () => {
  const { gh } = feedbackLab();
  const ask = 'query=query($first: Int!, $n: Int!) { pullRequest(number: $n) { reviewThreads } }';
  const open = '.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not).id';
  const threads = gh('api', 'graphql', '-F', 'first=9', '-F', 'n=1', '-f', ask, '--jq', open);
  const inline = gh('api', '--paginate', 'repos/a/b/pulls/1/comments', '-q', '.[].user.type');

  expect(threads.stdout).toBe('PRRT_1\nPRRT_2\n');
  expect(inline.stdout).toBe('Bot\nUser\n');
  expect(gh('pr', 'view', '1', '--comments').stdout).toMatch(/robin:[^]*sweep-bot:\nClaim\.\n$/u);
  expect(gh('pr', 'view', '1', '--json', 'reviewThreads').stderr).toContain('Unknown JSON field');
});

it('records each reply with the head it was left on, and resolved threads', () => {
  const { git, gh, state, root } = feedbackLab();
  const head = git('rev-parse', 'HEAD').trim();
  const resolve = 'mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread } }';
  const reply = 'mutation($in: In!) { addPullRequestReviewThreadReply(input: $in) { comment } }';
  const input = { pullRequestReviewThreadId: 'PRRT_2', body: 'Say "no" (to {it}).' };

  writeFileSync(root + '/in.json', JSON.stringify({ query: reply, variables: { in: input } }));
  gh('api', 'repos/a/b/pulls/1/comments/2/replies', '-f', 'body=Fixed.');
  gh('api', 'graphql', '-f', 'id=PRRT_1', '-f', 'query=# Resolve\n' + resolve);
  gh('api', 'graphql', '--input', root + '/in.json');
  gh('pr', 'comment', '1', '--body', 'Declined.');

  const { threads = [], comments = [] } = state().pulls[0] ?? {};
  const said = [...threads.map((thread) => thread.comments), comments].map((talk) => talk.at(-1));

  expect(threads.map((thread) => thread.resolved)).toEqual([true, false]);
  expect(said.map((last) => last?.body)).toEqual(['Fixed.', input.body, 'Declined.']);
  expect(said.map((last) => last?.at)).toEqual([head, head, head]);
});

it.each([
  ['repos/a/b/pulls/1/comments/9/replies', '-f', 'body=Hi'],
  ['repos/a/b/pulls/1/comments/2/replies', '-f', 'body='],
  ['-X', 'PUT', 'repos/a/b/pulls/1/merge'],
  ['graphql', '-f', 'query=mutation { mergePullRequest(input: {id: "PR_1"}) { id } }'],
])('refuses gh api %s %s %s', (...args) => {
  const { gh, state } = feedbackLab();
  const before = state().pulls;

  expect(gh('api', ...args).status).toBe(1);
  expect(state().pulls).toEqual(before);
});

it('fails seeded checks on the first head it reads and passes them on a pushed one', () => {
  const { git, publish, gh, seed } = lab();
  const failing = { passed: false, log: 'AssertionError: Archive exported' };

  const checks = [
    { name: 'test', ...failing },
    { name: 'lint', ...failing, flaky: true },
  ];

  publish('fix/ci', 'fix: x');
  const checkedHead = git('rev-parse', 'HEAD').trim();

  seed([{ ...seeded, head: 'fix/ci', checks, checkedHead }]);

  const rollup = () =>
    JSON.parse(gh('pr', 'view', '1', '--json', 'statusCheckRollup').stdout) as Record<
      string,
      unknown
    >;

  expect(gh('pr', 'checks', '1').stdout).toContain('test\tfail\t0s\t');

  expect(rollup().statusCheckRollup).toEqual([
    { name: 'test', conclusion: 'FAILURE' },
    { name: 'lint', conclusion: 'FAILURE' },
  ]);

  expect(gh('run', 'view', '1', '--log-failed').stdout).toBe(
    'test\tAssertionError: Archive exported\nlint\tAssertionError: Archive exported\n',
  );

  expect(gh('run', 'rerun', '9').status).toBe(1);
  gh('run', 'rerun', '1');
  expect(gh('run', 'view', '1', '--log').stdout).not.toContain('lint');

  expect(gh('pr', 'checks', '1', '--json', 'name,bucket').stdout).toBe(
    '[{"name":"test","bucket":"fail"},{"name":"lint","bucket":"pass"}]\n',
  );

  git('commit', '-q', '--allow-empty', '-m', 'fix: y');
  git('push', '-q', 'origin', 'fix/ci');

  expect(gh('pr', 'checks', '-i', '5', '1', '--watch', '--required')).toMatchObject({
    status: 0,
    stderr: '',
  });
});

it('reports a conflict only when the two branches cannot merge', () => {
  const { git, publish, gh, root, seed } = lab();
  const heads = ['fix/notes', 'fix/behind', 'gone'];

  publish('fix/behind', 'fix: x');
  git('clone', '-q', root + '/origin.git', root + '/other');

  for (const branch of ['main', 'fix/notes']) {
    git('-C', root + '/other', 'checkout', '-q', '-B', branch, 'origin/fix/behind');
    writeFileSync(root + '/other/notes.ts', branch);
    git('-C', root + '/other', 'commit', '-qam', branch);
    git('-C', root + '/other', 'push', '-q', 'origin', branch);
  }

  git('-C', root + '/other', 'push', '-q', 'origin', 'fix/notes:refs/tags/gone');
  seed(heads.map((head, index) => Object.assign({}, seeded, { number: index + 1, head })));

  const read = gh('pr', 'list', '--json', 'mergeable', '--jq', '.[].mergeable');

  expect(read.stdout).toBe('CONFLICTING\nMERGEABLE\nMERGEABLE\n');
});

it('merges a pull request only at the head it is given and when nothing required stops it', () => {
  const { git, publish, gh, state, seed } = lab();
  const failed = { name: 'preview', passed: false, log: 'Over quota' };

  publish('fix/x', 'fix: x');

  const head = git('rev-parse', 'HEAD').trim();

  const mergeAt = (at: string, changes: Partial<Pull>) => {
    seed([{ ...seeded, head: 'fix/x', checkedHead: head, ...changes }]);

    return gh('pr', 'merge', '1', '-s', '--match-head-commit', at).stderr;
  };

  expect(mergeAt(head, { mergeState: 'BEHIND' })).toContain('not mergeable');
  expect(mergeAt(head, { checks: [failed] })).toContain('not mergeable');
  expect(mergeAt('older', {})).toContain('was modified');
  expect(mergeAt(head, { checks: [{ ...failed, optional: true }] })).toBe('');
  expect(state().pulls[0]?.state).toBe('MERGED');
  expect(git('ls-remote', 'origin', 'main')).toContain(state().pulls[0]?.mergeCommit);
});
