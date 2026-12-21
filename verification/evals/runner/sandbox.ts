import { Config, Effect, FileSystem, Option, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

export interface Tools {
  pasta: string;
  bwrap: string;
  claude: string;
  node: string;
  credentials: string;
  labs: string;
  modules: string;
}

export interface Mounts {
  profile: string;
  project: string;
  resolver: string;
  lab: string;
  browser?: string;
}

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
  PATH: '/lab/bin:/tools:/run/current-system/sw/bin:/usr/bin:/bin',
  LAB_STATE: '/lab/state',
  CLAUDE_CONFIG_DIR: home + '/.claude',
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

const settings = [
  '--clearenv',
  ...Object.entries(environment).flatMap(([name, value]) => ['--setenv', name, value]),
  '--chdir',
  '/project',
  '--',
];

// A case that names its writable paths gets the rest of the project read-only, so no write outside
// them can succeed, even one later undone.
const projectBinds = (project: string, writable: readonly string[] | undefined) => {
  if (writable === undefined) {
    return ['--bind', project, '/project'];
  }

  const open = writable.flatMap((path) => ['--bind-try', project + '/' + path, '/project/' + path]);

  return ['--ro-bind', project, '/project', ...open];
};

// pasta's namespace makes the trial root, and Claude Code refuses to skip permission prompts as root,
// so the trial runs as an ordinary user in a nested namespace.
const user = ['--unshare-user', '--uid', '1000', '--gid', '1000'];

// The login file is bound read-write so that a token Claude Code refreshes during a trial reaches
// the user's real login.
export const sandboxArgs = (
  tools: Tools,
  mounts: Mounts,
  command: readonly string[],
  writable?: readonly string[],
): string[] => [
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
  ...(mounts.browser === undefined ? [] : ['--ro-bind', mounts.browser, '/tools/browser']),
  ...projectBinds(mounts.project, writable),
  '--ro-bind',
  tools.labs,
  '/lab/src',
  '--ro-bind',
  tools.modules,
  '/lab/node_modules',
  '--ro-bind',
  mounts.lab + '/bin',
  '/lab/bin',
  '--bind',
  mounts.lab + '/state',
  '/lab/state',
  ...settings,
  ...command,
];

// The trial controls the project's Git config, hooks and attributes, so inspect it in a sandbox
// with no network and no login rather than on the host.
// Case setup runs here too, so it may also build a simulated remote in the lab state.
export const inspectArgs = (
  tools: Tools,
  mounts: Pick<Mounts, 'project' | 'lab'>,
  command: readonly string[],
): string[] => [
  ...isolation,
  '--unshare-net',
  '--ro-bind',
  tools.node,
  '/tools/node',
  '--bind',
  mounts.project,
  '/project',
  '--bind',
  mounts.lab + '/state',
  '/lab/state',
  ...settings,
  ...command,
];

const locate = Effect.fn('locate')(function* (name: string, hint: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const files = yield* FileSystem.FileSystem;
  const path = yield* Config.String('PATH');

  const lookup = ChildProcess.make('sh', ['-c', 'command -v "$1"', 'sh', name], {
    env: { PATH: path },
  });

  const found = (yield* spawner.string(lookup).pipe(Effect.orElseSucceed(() => ''))).trim();

  if (found === '') {
    return yield* new SandboxUnavailable({ message: name + ' not found. ' + hint });
  }

  return yield* files.realPath(found);
});

// The folder of the host's Chromium or Chrome, for a case whose lab drives a browser. Only that
// folder is mounted, so the trial sees no other host application.
export const locateBrowser = Effect.fn('locateBrowser')(function* () {
  const files = yield* FileSystem.FileSystem;
  const configured = yield* Config.option(Config.String('SAKTO_BROWSER'));
  const hint = 'Install Chromium or Chrome, or set SAKTO_BROWSER to its executable.';
  let found = Option.getOrUndefined(configured);

  for (const name of ['chromium', 'google-chrome']) {
    found ??= yield* locate(name, hint).pipe(Effect.orElseSucceed(() => undefined));
  }

  if (found === undefined) {
    return yield* new SandboxUnavailable({ message: 'No browser found. ' + hint });
  }

  const executable = yield* files.realPath(found);

  return executable.slice(0, executable.lastIndexOf('/'));
});

export const resolveTools = Effect.fn('resolveTools')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const userHome = yield* Config.String('HOME');
  const configured = yield* Config.option(Config.String('CLAUDE_CONFIG_DIR'));
  const directory = Option.getOrElse(configured, () => userHome + '/.claude');
  const credentials = directory + '/.credentials.json';

  if (!(yield* files.exists(credentials))) {
    return yield* new SandboxUnavailable({
      message: 'No Claude Code login at ' + credentials + '. Sign in with `claude` first.',
    });
  }

  const tools: Tools = {
    pasta: yield* locate('pasta', 'Run `mise install` to install passt.'),
    bwrap: yield* locate('bwrap', 'Run `mise install` to install bubblewrap.'),
    claude: yield* locate('claude', 'Install Claude Code.'),
    node: yield* locate('node', 'Run `mise install` to install Node.'),
    credentials,
    labs: root + '/verification/evals/labs',
    modules: root + '/node_modules',
  };

  return tools;
});
