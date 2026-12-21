import { existsSync } from 'node:fs';

// The sandbox's own `git`, never the lab's wrapper in `/lab/bin`, so a simulator's reads leave no
// receipt of their own.
export const realGit: string =
  ['/run/current-system/sw/bin/git', '/usr/bin/git', '/bin/git'].find((path) => existsSync(path)) ??
  'git';
