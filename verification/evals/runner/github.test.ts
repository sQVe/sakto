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
