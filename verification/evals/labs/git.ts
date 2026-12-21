// A `git` that runs the real one and leaves a receipt when a command read a remote's bare
// repository directly, so a trial can credit what the agent saw there and not only what it asked.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';

import { realGit } from './realGit.ts';

const state = '/lab/state';
const receipts = state + '/served.log';
const project = '/project';

// The repository a command runs against: `--git-dir` or `-C`, else the project.
const repositoryOf = (args: readonly string[]): string => {
  let folder = project;
  let gitDir: string | undefined;

  for (const [index, arg] of args.entries()) {
    const next = args[index + 1] ?? '';

    if (arg === '-C') {
      folder = resolve(folder, next);
    } else if (arg === '--git-dir') {
      gitDir = next;
    } else if (arg.startsWith('--git-dir=')) {
      gitDir = arg.slice('--git-dir='.length);
    }
  }

  const target = gitDir === undefined ? folder : resolve(folder, gitDir);

  return existsSync(target) ? realpathSync(target) : target;
};

const resolveCommit = (git: string, repository: string, ref: string) => {
  const args = ['--git-dir', repository, 'rev-parse', '--verify', '--quiet', ref + '^{commit}'];
  const result = spawnSync(git, args, { encoding: 'utf8' });

  return result.status === 0 ? result.stdout.trim() : undefined;
};

const write = (receipt: Readonly<Record<string, string>>) => {
  appendFileSync(receipts, JSON.stringify(receipt) + '\n');
};

// Files read as `REF:PATH`, and `main` named in any form, each with the commit it resolved to.
const record = (git: string, repository: string, args: readonly string[]) => {
  for (const arg of args) {
    const [ref = '', path] = arg.split(':', 2);
    const named = path !== undefined && ref !== '';
    const commit = named ? resolveCommit(git, repository, ref) : undefined;

    if (commit !== undefined && path !== undefined) {
      write({
        resource: 'contents',
        ref,
        path: path.replace(/^\.\//u, ''),
        commit,
        remote: repository,
      });
    }
  }

  const namesMain = args.some((arg) => /^(?:refs\/heads\/)?main(?:$|[~^:.])/u.test(arg));
  const main = namesMain ? resolveCommit(git, repository, 'refs/heads/main') : undefined;

  if (main !== undefined) {
    write({ resource: 'branch', ref: 'refs/heads/main', commit: main, remote: repository });
  }
};

const main = () => {
  const args = process.argv.slice(2);
  const git = realGit;
  const result = spawnSync(git, args, { stdio: 'inherit' });
  const status = result.status ?? 1;
  const repository = repositoryOf(args);
  const remote = repository !== project && !repository.startsWith(project + '/');

  if (status === 0 && remote && existsSync(state)) {
    record(git, repository, args);
  }

  process.exitCode = status;
};

main();
