import { Effect, FileSystem } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { execute, inspect, prepare, verify } from './project.ts';
import type { Bundles } from './project.ts';
import { sandboxArgs } from './sandbox.ts';
import type { Mounts, Tools } from './sandbox.ts';
import type { Case, Observation, Verification } from './suite.ts';
import { parseTrace } from './trace.ts';
import type { Action } from './trace.ts';

export type { Bundles } from './project.ts';

export interface Settings {
  model: string;
  effort: string;
  seconds: number;
}

interface Turn {
  prompt: string;
  exit: number;
  status: 'completed' | 'error' | 'timeout';
  reply: string;
  catalog: readonly string[] | null;
  selected: readonly string[];
  actions: readonly Action[];
  denied: number | null;
  model: string | null;
}

interface TrialResult {
  planned: number;
  turns: Turn[];
  checks: Readonly<Record<string, boolean>>;
  status: string;
  log: string;
  patch: string;
  gitFiles: Readonly<Record<string, string>>;
  lab: Readonly<Record<string, string>>;
  verification: Verification | null;
}

interface Session {
  tools: Tools;
  mounts: Mounts;
  settings: Settings;
  item: Case;
  output: string;
  secrets: Set<string>;
}

const timedOut = 124;

const minimumSecret = 20;

// Bounds the replies a case may add after its scripted turns, so a case that never settles ends.
const maxFollowUps = 5;

const secretsIn = (login: string) =>
  [...login.matchAll(/"([^"\\]+)"/gu)]
    .map((match) => match[1] ?? '')
    .filter((value) => value.length >= minimumSecret);

const loginSecrets = Effect.fn('loginSecrets')(function* (tools: Tools, known: Set<string>) {
  const files = yield* FileSystem.FileSystem;
  const login = yield* files.readFileString(tools.credentials);

  for (const secret of secretsIn(login)) {
    known.add(secret);
  }
});

const redact = (text: string, secrets: ReadonlySet<string>) => {
  let clean = text;

  for (const secret of secrets) {
    clean = clean.replaceAll(secret, '[redacted]');
  }

  return clean;
};

const redactAll = (
  texts: Readonly<Record<string, string>>,
  secrets: ReadonlySet<string>,
): Readonly<Record<string, string>> => {
  const entries = Object.entries(texts).map(([name, text]): [string, string] => [
    name,
    redact(text, secrets),
  ]);

  return Object.fromEntries(entries);
};

// A hook that ends the session when the agent selects one of these skills, before Claude Code
// delivers its guidance. Skill names match the suite's pattern, so they need no quoting.
const stopHook = (skills: readonly string[]) => {
  const script = [
    'let input = "";',
    'process.stdin.on("data", (chunk) => { input += chunk; });',
    'process.stdin.on("end", () => {',
    'const skill = String(JSON.parse(input).tool_input?.skill ?? "");',
    'const stops = ' + JSON.stringify(skills) + ';',
    'if (stops.some((stop) => skill === stop || skill.endsWith(":" + stop))) {',
    'process.stdout.write(JSON.stringify({ continue: false, stopReason: "The case ends here." }));',
    '}',
    '});',
  ].join(' ');

  return { type: 'command', command: "node -e '" + script + "'" };
};

export const harnessSettings = (item: Case): string => {
  const settings = { disableBundledSkills: true, autoMemoryEnabled: false };

  if (item.stopAt === undefined) {
    return JSON.stringify(settings);
  }

  const hooks = { PreToolUse: [{ matcher: 'Skill', hooks: [stopHook(item.stopAt)] }] };

  return JSON.stringify({ ...settings, hooks });
};

const harnessArgs = (item: Case) => {
  const args = ['--disallowedTools', 'WebFetch', 'WebSearch', ...(item.disallowedTools ?? [])];

  if (item.agents !== undefined) {
    args.push('--agents', JSON.stringify(item.agents));
  }

  if (item.context !== undefined) {
    args.push('--append-system-prompt', item.context);
  }

  return args;
};

const claudeArgs = (settings: Settings, prompt: string, item: Case, session?: string) => {
  const args = [
    'claude',
    '-p',
    '--model',
    settings.model,
    '--effort',
    settings.effort,
    '--settings',
    harnessSettings(item),
    '--strict-mcp-config',
    '--permission-mode',
    'bypassPermissions',
    '--output-format',
    'stream-json',
    '--verbose',
    ...harnessArgs(item),
  ];

  if (session !== undefined) {
    args.push('--resume', session);
  }

  args.push('--', prompt);

  return args;
};

const stoppedAt = (item: Case, selected: readonly string[]) =>
  selected.some((name) =>
    (item.stopAt ?? []).some((stop) => name === stop || name.endsWith(':' + stop)),
  );

// A turn that completes in a session other than the one it resumed did not continue the case. A
// turn the case ends at a selected skill is complete, whatever Claude Code reports for the stop.
const turnStatus = (
  exit: number,
  traced: 'completed' | 'error',
  continued: boolean,
  stopped: boolean,
) => {
  if (exit === timedOut) {
    return 'timeout';
  }

  if (stopped) {
    return 'completed';
  }

  return exit === 0 && continued ? traced : 'error';
};

const runTurn = Effect.fn('runTurn')(function* (
  context: Session,
  prompt: string,
  index: number,
  session: string | undefined,
) {
  const files = yield* FileSystem.FileSystem;
  const { tools, mounts, settings, item, output, secrets } = context;
  const args = claudeArgs(settings, prompt, item, session);
  const command = sandboxArgs(tools, mounts, args, item.writable);
  const timeout = ['--kill-after=10', String(settings.seconds), ...command];
  const result = yield* execute('timeout', timeout);

  yield* loginSecrets(tools, secrets);

  const raw = redact(result.output, secrets);
  const trace = parseTrace(raw);
  const resumed = session === undefined || trace.session === session;
  const continued = trace.session !== undefined && resumed;
  const name = output + '/turn-' + String(index + 1);

  yield* files.writeFileString(name + '.jsonl', raw);
  yield* files.writeFileString(name + '.err', redact(result.errors, secrets));

  const turn: Turn = {
    prompt,
    exit: result.exit,
    status: turnStatus(result.exit, trace.status, continued, stoppedAt(item, trace.selected)),
    reply: trace.reply,
    catalog: trace.catalog ?? null,
    selected: trace.selected,
    actions: trace.actions,
    denied: trace.denied,
    model: trace.model ?? null,
  };

  return { turn, session: trace.session };
});

// Returns the next prompt, or none once the case is done. A follow-up past the limit still counts
// as planned, so the trial reads as unfinished.
const nextPrompt = (item: Case, turns: readonly Turn[], prompts: string[]) => {
  const index = turns.length;

  if (index < prompts.length) {
    return prompts[index];
  }

  const followUp = item.next?.(turns.map((turn) => turn.reply));

  if (followUp !== undefined) {
    prompts.push(followUp);
  }

  const room = prompts.length <= item.turns.length + maxFollowUps;

  return room ? followUp : undefined;
};

export const runTrial = Effect.fn('runTrial')(function* (
  item: Case,
  bundles: Bundles,
  settings: Settings,
  tools: Tools,
  output: string,
) {
  const files = yield* FileSystem.FileSystem;
  const random = yield* SecureRandom.SecureRandom;
  const directory = yield* files.makeTempDirectoryScoped({ prefix: 'sakto-trial-' });
  const seeded = yield* random.uuidV4();
  const { mounts, tree } = yield* prepare(directory, item, bundles, tools, seeded);
  const context: Session = { tools, mounts, settings, item, output, secrets: new Set() };
  const seededHistory = item.history !== undefined && item.history.length > 0;
  const turns: Turn[] = [];
  const prompts: string[] = [...item.turns];
  let session = seededHistory ? seeded : undefined;
  let prompt = nextPrompt(item, turns, prompts);

  yield* files.makeDirectory(output, { recursive: true });
  yield* loginSecrets(tools, context.secrets);

  while (prompt !== undefined) {
    const result = yield* runTurn(context, prompt, turns.length, session);

    turns.push(result.turn);
    session = result.session;
    const going = result.turn.status === 'completed' && !stoppedAt(item, result.turn.selected);

    prompt = going ? nextPrompt(item, turns, prompts) : undefined;
  }

  const inspected = yield* inspect(tools, mounts, tree);
  const checked = yield* verify(tools, mounts, item.verify);
  const verification = checked && { ...checked, output: redact(checked.output, context.secrets) };
  const patch = redact(inspected.patch, context.secrets);
  const lab = redactAll(inspected.lab, context.secrets);
  const gitFiles = redactAll(inspected.gitFiles, context.secrets);

  const observation: Observation = {
    replies: turns.map((turn) => turn.reply),
    actions: turns.flatMap((turn) => turn.actions),
    turns: turns.map(({ reply, actions, selected }) => ({ reply, actions, selected })),
    selected: turns.flatMap((turn) => turn.selected),
    files: inspected.files,
    gitFiles,
    lab,
    verification,
    installed: Object.keys(bundles),
    status: inspected.status,
    log: inspected.log,
    patch,
    changed: inspected.changed,
  };

  yield* files.writeFileString(output + '/changes.patch', patch);

  return {
    planned: prompts.length,
    turns,
    checks: item.checks?.(observation) ?? {},
    status: inspected.status,
    log: inspected.log,
    patch,
    gitFiles,
    lab,
    verification,
  } satisfies TrialResult;
}, Effect.scoped);
