import { pathToFileURL } from 'node:url';

import { Effect, FileSystem, Schema } from 'effect';

import type { Action } from './trace.ts';

// One turn as a check sees it: the reply, the tools called and the skills chosen.
interface ObservedTurn {
  reply: string;
  actions: readonly Action[];
  selected: readonly string[];
}

export interface Observation {
  replies: readonly string[];
  actions: readonly Action[];
  turns: readonly ObservedTurn[];
  selected: readonly string[];
  files: Readonly<Record<string, string>>;
  gitFiles: Readonly<Record<string, string>>;
  lab: Readonly<Record<string, string>>;
  verification: Verification | null;
  installed: readonly string[];
  status: string;
  log: string;
  patch: string;
  changed: readonly string[];
}

export interface Verification {
  exit: number;
  output: string;
}

export interface Message {
  role: 'user' | 'assistant';
  text: string;
}

// `hosted` commands are answered by a module in `verification/evals/hosts/`, run on the host where
// the agent cannot read or change it. `browser` gives those services the host's browser.
interface Lab {
  commands: Readonly<Record<string, string>>;
  hosted?: Readonly<Record<string, string>>;
  state?: unknown;
  browser?: boolean;
}

interface Helper {
  description: string;
  prompt: string;
  model?: string;
  tools?: readonly string[];
}

export interface Case {
  id: string;
  turns: readonly [string, ...string[]];
  context?: string;
  files: Readonly<Record<string, string>>;
  setup?: string;
  verify?: string;
  history?: readonly Message[];
  lab?: Lab;
  agents?: Readonly<Record<string, Helper>>;
  disallowedTools?: readonly string[];
  writable?: readonly string[];
  stopAt?: readonly string[];
  next?: (replies: readonly string[]) => string | undefined;
  checks?: (observation: Observation) => Readonly<Record<string, boolean>>;
}

export interface Suite {
  skill: string;
  cases: readonly [Case, ...Case[]];
}

class InvalidSuite extends Schema.TaggedError<InvalidSuite, { readonly brand: unique symbol }>()(
  'InvalidSuite',
  { message: Schema.String },
) {}

// Each hyphen starts a word with a letter, so the camelCase suite file names stay distinct.
export const skillPattern = /^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/u;

export const journeyPath = (skill: string): string => 'verification/journeys/' + skill + '.md';

// File names are camelCase, so `catch-up` lives in `catchUp.ts`.
export const suitePath = (skill: string): string => {
  const file = skill.replaceAll(/-([a-z])/gu, (_match, letter: string) => letter.toUpperCase());

  return 'verification/evals/skills/' + file + '.ts';
};

const insideProject = (name: string) => {
  const parts = name.split('/');
  const escapes = parts.some((part) => part === '' || part === '.' || part === '..');

  return !escapes && parts[0] !== '.git';
};

const text = Schema.String;

// A path under the project, which may name a folder inside `.git`.
const relativePath = text.check(
  Schema.makeFilter((path) => path.split('/').every((part) => !['', '.', '..'].includes(part))),
);

const projectTree = Schema.Record(text, text).check(
  Schema.makeFilter((tree) => Object.keys(tree).every(insideProject)),
);

const hook = Schema.declare((value): value is () => unknown => typeof value === 'function');
const moduleName = text.check(Schema.isPattern(/^[a-z][a-z0-9-]*\.ts$/u));

const caseSchema = Schema.Struct({
  id: text,
  turns: Schema.NonEmptyArray(text),
  context: Schema.optionalKey(text),
  files: projectTree,
  setup: Schema.optionalKey(text),
  verify: Schema.optionalKey(text),
  history: Schema.optionalKey(
    Schema.Array(Schema.Struct({ role: Schema.Literals(['user', 'assistant']), text })),
  ),
  lab: Schema.optionalKey(
    Schema.Struct({
      commands: Schema.Record(text.check(Schema.isPattern(skillPattern)), moduleName),
      hosted: Schema.optionalKey(
        Schema.Record(text.check(Schema.isPattern(skillPattern)), moduleName),
      ),
      state: Schema.optionalKey(Schema.Unknown),
      browser: Schema.optionalKey(Schema.Boolean),
    }),
  ),
  agents: Schema.optionalKey(
    Schema.Record(
      text,
      Schema.Struct({
        description: text,
        prompt: text,
        model: Schema.optionalKey(text),
        tools: Schema.optionalKey(Schema.Array(text)),
      }),
    ),
  ),
  disallowedTools: Schema.optionalKey(Schema.Array(text)),
  writable: Schema.optionalKey(Schema.Array(relativePath)),
  stopAt: Schema.optionalKey(Schema.Array(text.check(Schema.isPattern(skillPattern)))),
  next: Schema.optionalKey(hook),
  checks: Schema.optionalKey(hook),
});

const suiteSchema = Schema.Struct({ skill: text, cases: Schema.NonEmptyArray(caseSchema) });

// The schema checks every field. It sees hooks only as functions, as the suite author typed them.
const isSuite = (value: unknown): value is Suite => Schema.is(suiteSchema)(value);

export const duplicates = (ids: readonly string[]): string[] =>
  ids.filter((id, index) => ids.indexOf(id) !== index);

export const loadSuite = Effect.fn('loadSuite')(function* (root: string, skill: string) {
  if (!skillPattern.test(skill)) {
    return yield* new InvalidSuite({ message: 'Invalid skill name: ' + skill });
  }

  const files = yield* FileSystem.FileSystem;
  const source = root + '/' + suitePath(skill);

  if (!(yield* files.exists(source))) {
    return yield* new InvalidSuite({ message: 'No runnable suite at ' + suitePath(skill) });
  }

  const module = yield* Effect.tryPromise({
    try: (): Promise<Record<string, unknown>> => import(pathToFileURL(source).href),
    catch: (cause) =>
      new InvalidSuite({ message: 'Cannot load ' + suitePath(skill) + ': ' + String(cause) }),
  });

  const suite = module.suite;

  if (!isSuite(suite) || suite.skill !== skill) {
    return yield* new InvalidSuite({ message: suitePath(skill) + ' must export a valid `suite`' });
  }

  const repeated = duplicates(suite.cases.map((item) => item.id));

  if (repeated.length > 0) {
    return yield* new InvalidSuite({ message: 'Duplicate cases: ' + repeated.join(', ') });
  }

  return suite;
});

const cells = (line: string) =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());

export const journeyCases = (markdown: string): string[] => {
  const ids: string[] = [];
  let inTable = false;

  for (const line of markdown.split('\n')) {
    const row = line.startsWith('|');
    const [cell = ''] = row ? cells(line) : [];
    const first = cell.replaceAll('`', '');

    if (!row) {
      inTable = false;
    } else if (first === 'Case') {
      inTable = true;
    } else if (inTable && !/^:?-+:?$/u.test(first)) {
      ids.push(first);
    }
  }

  return ids;
};
