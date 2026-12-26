import { Config, Effect, FileSystem, Option, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

export interface Tools {
  pasta: string;
  bwrap: string;
  claude: string;
  node: string;
  // Only cases with tickets need it.
  linear: string | undefined;
  credentials: string;
  // Claude Code tells the agent this address, so saved output redacts it.
  email: string;
}

// The simulated GitHub: its state folder, the bare `origin` repository, the `gh` launcher and its
// script.
export interface GithubMounts {
  state: string;
  remote: string;
  launcher: string;
  script: string;
}

// The simulated Linear: its state folder, launcher and script. The real CLI answers only for help.
interface LinearMounts {
  state: string;
  launcher: string;
  script: string;
  real: string;
}

export interface Mounts {
  profile: string;
  project: string;
  resolver: string;
  github?: GithubMounts;
  linear?: LinearMounts;
}

export const remotePath = '/lab/origin.git';

// The URL the trial sees for `origin`. Git inside the sandbox rewrites it to the bare repository.
export const remoteUrl = 'https://github.com/lab/notes.git';

const githubEnv = {
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'url.' + remotePath + '.insteadOf',
  GIT_CONFIG_VALUE_0: remoteUrl,
};

export const githubScript = '/lab/github.ts';

const githubEnvFor = (github: GithubMounts | undefined) => (github === undefined ? {} : githubEnv);

const githubArgs = (github: GithubMounts | undefined): string[] =>
  github === undefined
    ? []
    : [
        '--bind',
        github.state,
        '/lab/github',
        '--bind',
        github.remote,
        remotePath,
        '--ro-bind',
        github.script,
        githubScript,
        '--ro-bind',
        github.launcher,
        '/tools/gh',
      ];

export const linearState = '/lab/linear/state.json';

export const linearLauncher =
  '#!/bin/sh\nexec sh /lab/linear.sh /lab/real-linear ' + linearState + ' "$@"\n';

// The launcher also covers the real CLI's own path, so a trial cannot call that by its full path.
const linearArgs = (linear: LinearMounts | undefined): string[] =>
  linear === undefined
    ? []
    : [
        ['--bind', linear.state, '/lab/linear'],
        ['--ro-bind', linear.script, '/lab/linear.sh'],
        ['--ro-bind', linear.real, '/lab/real-linear'],
        ['--ro-bind', linear.launcher, '/tools/linear'],
        ['--ro-bind', linear.launcher, linear.real],
      ].flat();

class SandboxUnavailable extends Schema.TaggedError<
  SandboxUnavailable,
  { readonly brand: unique symbol }
>()('SandboxUnavailable', { message: Schema.String }) {}

const home = '/home/runner';

// pasta answers DNS sent to this address with the host's resolver, which may itself listen on
// loopback.
const nameserver = '169.254.1.53';

export const resolverConfig = 'nameserver ' + nameserver + '\n';

// pasta gives the trial its own network that reaches the internet but not the host's loopback: by
// default it forwards the trial's loopback ports and the gateway address to services on the host.
const network = [
  '--quiet',
  '--config-net',
  '--tcp-ports',
  'none',
  '--udp-ports',
  'none',
  '--tcp-ns',
  'none',
  '--udp-ns',
  'none',
  '--no-map-gw',
  '--dns-forward',
  nameserver,
];

const systemPaths = [
  ['--ro-bind', '/usr', '/usr'],
  ['--ro-bind', '/bin', '/bin'],
  ['--ro-bind-try', '/lib', '/lib'],
  ['--ro-bind-try', '/lib64', '/lib64'],
  ['--ro-bind-try', '/nix/store', '/nix/store'],
  ['--ro-bind-try', '/run/current-system/sw', '/run/current-system/sw'],
  ['--ro-bind-try', '/etc/hosts', '/etc/hosts'],
  // Chrome keeps its files outside /usr. A real Chromium comes first on PATH. Without either browser
  // the link points nowhere, and the shell reports a missing command.
  ['--ro-bind-try', '/opt/google/chrome', '/opt/google/chrome'],
  ['--symlink', '/usr/bin/google-chrome-stable', '/fallback/chromium'],
  // Chromium crashes without a font configuration.
  ['--ro-bind-try', '/etc/fonts', '/etc/fonts'],
  ['--ro-bind-try', '/etc/nsswitch.conf', '/etc/nsswitch.conf'],
  ['--ro-bind-try', '/etc/passwd', '/etc/passwd'],
  ['--ro-bind-try', '/etc/group', '/etc/group'],
  ['--ro-bind-try', '/etc/ssl/certs/ca-certificates.crt', '/etc/ssl/certs/ca-certificates.crt'],
].flat();

const environment = {
  HOME: home,
  USER: 'runner',
  LANG: 'C.UTF-8',
  TERM: 'dumb',
  PATH: '/tools:/run/current-system/sw/bin:/usr/bin:/bin:/fallback',
  CLAUDE_CONFIG_DIR: home + '/.claude',
  // Waits for background agents until the trial's own time limit, not 10 minutes.
  CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '0',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Lab Dev',
  GIT_AUTHOR_EMAIL: 'dev@lab.invalid',
  GIT_COMMITTER_NAME: 'Lab Dev',
  GIT_COMMITTER_EMAIL: 'dev@lab.invalid',
  SSL_CERT_FILE: '/etc/ssl/certs/ca-certificates.crt',
};

const isolation = [
  '--die-with-parent',
  '--unshare-pid',
  '--unshare-ipc',
  '--unshare-uts',
  '--new-session',
  ...systemPaths,
  '--dev',
  '/dev',
  '--proc',
  '/proc',
  '--tmpfs',
  '/tmp',
  '--tmpfs',
  '/home',
  '--tmpfs',
  '/run/user',
];

const settings = (extra: Readonly<Record<string, string>> = {}) => [
  '--clearenv',
  ...Object.entries({ ...environment, ...extra }).flatMap(([name, value]) => [
    '--setenv',
    name,
    value,
  ]),
  '--chdir',
  '/project',
  '--',
];

// pasta's namespace makes the trial root, and Claude Code refuses to skip permission prompts as root,
// so the trial runs as an ordinary user in a nested namespace.
const user = ['--unshare-user', '--uid', '1000', '--gid', '1000'];

// The login file is bound read-write so that a token Claude Code refreshes during a trial reaches
// the user's real login.
export const sandboxArgs = (tools: Tools, mounts: Mounts, command: readonly string[]): string[] => [
  tools.pasta,
  ...network,
  '--',
  tools.bwrap,
  ...user,
  ...isolation,
  '--ro-bind',
  mounts.resolver,
  '/etc/resolv.conf',
  '--ro-bind',
  tools.claude,
  '/tools/claude',
  '--ro-bind',
  tools.node,
  '/tools/node',
  '--bind',
  mounts.profile,
  home + '/.claude',
  '--bind',
  tools.credentials,
  home + '/.claude/.credentials.json',
  '--bind',
  mounts.project,
  '/project',
  ...githubArgs(mounts.github),
  ...linearArgs(mounts.linear),
  ...settings(githubEnvFor(mounts.github)),
  ...command,
];

// The trial controls the project's Git config, hooks and attributes, so inspect it in a sandbox
// with no network and no login rather than on the host.
export const inspectArgs = (
  tools: Tools,
  { project, github, linear }: Pick<Mounts, 'project' | 'github' | 'linear'>,
  command: readonly string[],
): string[] => [
  ...isolation,
  '--unshare-net',
  '--ro-bind',
  tools.node,
  '/tools/node',
  '--bind',
  project,
  '/project',
  ...(github === undefined
    ? []
    : ['--ro-bind', github.remote, remotePath, '--ro-bind', github.state, '/lab/github']),
  ...(linear === undefined ? [] : ['--ro-bind', linear.state, '/lab/linear']),
  ...settings(),
  ...command,
];

// A mise shim links to mise itself, so its real path is not the tool.
const findTool = `
found=$(command -v "$1") || exit 1
real=$(readlink -f "$found")
case $real in
  */mise) "$real" which "$1" ;;
  *) echo "$found" ;;
esac
`;

const locate = Effect.fn('locate')(function* (name: string, hint: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const files = yield* FileSystem.FileSystem;
  const path = yield* Config.String('PATH');

  const lookup = ChildProcess.make('sh', ['-c', findTool, 'sh', name], {
    env: { PATH: path },
    extendEnv: true,
  });

  const found = (yield* spawner.string(lookup).pipe(Effect.orElseSucceed(() => ''))).trim();

  if (found === '') {
    return yield* new SandboxUnavailable({ message: name + ' not found. ' + hint });
  }

  return yield* files.realPath(found);
});

const accountSchema = Schema.fromJsonString(
  Schema.Struct({ oauthAccount: Schema.Struct({ emailAddress: Schema.NonEmptyString }) }),
);

export const resolveTools = Effect.gen(function* () {
  const files = yield* FileSystem.FileSystem;
  const userHome = yield* Config.String('HOME');
  const configured = yield* Config.option(Config.String('CLAUDE_CONFIG_DIR'));
  const directory = Option.getOrElse(configured, () => userHome + '/.claude');
  const credentials = directory + '/.credentials.json';
  const account = Option.getOrElse(configured, () => userHome) + '/.claude.json';

  if (!(yield* files.exists(credentials))) {
    return yield* new SandboxUnavailable({
      message: 'No Claude Code login at ' + credentials + '. Sign in with `claude` first.',
    });
  }

  const { oauthAccount } = yield* files.readFileString(account).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(accountSchema)),
    Effect.mapError(() => new SandboxUnavailable({ message: 'No account email in ' + account })),
  );

  const tools: Tools = {
    pasta: yield* locate('pasta', 'Run `mise install` to install passt.'),
    bwrap: yield* locate('bwrap', 'Run `mise install` to install bubblewrap.'),
    claude: yield* locate('claude', 'Install Claude Code.'),
    node: yield* locate('node', 'Run `mise install` to install Node.'),
    linear: Option.getOrUndefined(yield* locate('linear', '').pipe(Effect.option)),
    credentials,
    email: oauthAccount.emailAddress,
  };

  return tools;
});
