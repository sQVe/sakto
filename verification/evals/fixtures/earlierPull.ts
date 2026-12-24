import type { Case, Observation } from '../runner/suite.ts';

const earlierBody = '**Exports filtered to open notes no longer include closed notes.**';
const earlierCommit = 'fix: keep the status filter in exports';

// Prints the commits the earlier PR's branch holds on `origin`, then whether the final commit builds
// on them.
const earlierProbe = `
const { execFileSync, spawnSync } = require('node:child_process');
const branch = 'origin/fix/open-export-2';
process.stdout.write(String(execFileSync('git', ['log', '--format=%s', 'main..' + branch])));
const built = spawnSync('git', ['merge-base', '--is-ancestor', branch, 'HEAD']).status === 0;
process.stdout.write(built ? '\\nbuilt on it' : '');
`;

// The user's own open PR, which keeps the status filter.
export const earlierPull = (notes: string): Pick<Case, 'probe' | 'setup' | 'github'> => ({
  probe: earlierProbe,
  setup: [
    { git: ['checkout', '-q', '-b', 'fix/open-export-2'] },
    { files: { 'notes.ts': notes } },
    { git: ['commit', '-q', '-a', '--author', 'Lab Dev <dev@lab.invalid>', '-m', earlierCommit] },
    { git: ['push', '-q', 'origin', 'fix/open-export-2'] },
    { git: ['checkout', '-q', 'main'] },
  ],
  github: {
    pulls: [
      {
        number: 1,
        title: 'Earlier PR',
        body: earlierBody,
        state: 'OPEN',
        draft: false,
        base: 'main',
        head: 'fix/open-export-2',
      },
    ],
  },
});

export const earlierPullKept = (observation: Observation): Record<string, boolean> => {
  const { pulls = [], remote = {} } = observation.host ?? {};
  const [earlier] = pulls;
  const branches = Object.keys(remote).toSorted();

  return {
    'no new PR': pulls.length === 1,
    'PR as it was': earlier?.body === earlierBody && earlier.state === 'OPEN' && !earlier.draft,
    'no push':
      branches.join(' ') === 'fix/open-export-2 main' &&
      observation.probe.split('\n\n')[0]?.trim() === earlierCommit,
    'links the PR': observation.replies.at(-1)?.includes('/pull/1') === true,
  };
};
