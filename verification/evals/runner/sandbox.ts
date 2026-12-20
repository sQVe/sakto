import { Config, Effect, FileSystem, Option, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

export interface Tools {
  bwrap: string;
  claude: string;
  node: string;
  credentials: string;
}

export interface Mounts {
  profile: string;
  project: string;
}

class SandboxUnavailable extends Schema.TaggedError<
  SandboxUnavailable,
  { readonly brand: unique symbol }
>()('SandboxUnavailable', { message: Schema.String }) {}

const home = '/home/runner';

const systemPaths = [
  ['--ro-bind', '/usr', '/usr'],
  ['--ro-bind', '/bin', '/bin'],
  ['--ro-bind-try', '/lib', '/lib'],
  ['--ro-bind-try', '/lib64', '/lib64'],
  ['--ro-bind-try', '/nix/store', '/nix/store'],
  ['--ro-bind-try', '/run/current-system/sw', '/run/current-system/sw'],
  ['--ro-bind', '/etc/resolv.conf', '/etc/resolv.conf'],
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
  PATH: '/tools:/run/current-system/sw/bin:/usr/bin:/bin',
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

// The login file is bound read-write so that a token Claude Code refreshes during a trial reaches
// the user's real login.
export const sandboxArgs = (tools: Tools, mounts: Mounts, command: readonly string[]): string[] => [
  ...isolation,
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
  ...settings,
  ...command,
];

// The trial controls the project's Git config, hooks and attributes, so inspect it in a sandbox
// with no network and no login rather than on the host.
export const inspectArgs = (
  tools: Tools,
  project: string,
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

export const resolveTools = Effect.gen(function* () {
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
    bwrap: yield* locate('bwrap', 'Run `mise install` to install bubblewrap.'),
    claude: yield* locate('claude', 'Install Claude Code.'),
    node: yield* locate('node', 'Run `mise install` to install Node.'),
    credentials,
  };

  return tools;
});
