import { pathToFileURL } from 'node:url';

import { Effect, FileSystem, Schema } from 'effect';

export interface Observation {
  replies: readonly string[];
  files: Readonly<Record<string, string>>;
  status: string;
}

export interface Case {
  id: string;
  turns: readonly [string, ...string[]];
  context?: string;
  files: Readonly<Record<string, string>>;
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

export const skillPattern = /^[a-z][a-z0-9-]*$/u;

export const journeyPath = (skill: string): string => 'verification/journeys/' + skill + '.md';

export const suitePath = (skill: string): string => 'verification/evals/skills/' + skill + '.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string => typeof value === 'string';

const isTextList = (value: unknown): value is [string, ...string[]] =>
  Array.isArray(value) && value.length > 0 && value.every(isText);

const insideProject = (name: string) => {
  const parts = name.split('/');
  const escapes = parts.some((part) => part === '' || part === '.' || part === '..');

  return !escapes && parts[0] !== '.git';
};

const isProjectTree = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every(isText) && Object.keys(value).every(insideProject);

const isCase = (value: unknown): value is Case => {
  if (!isRecord(value)) {
    return false;
  }

  const required = isText(value.id) && isTextList(value.turns) && isProjectTree(value.files);
  const context = value.context === undefined || isText(value.context);
  const checks = value.checks === undefined || typeof value.checks === 'function';

  return required && context && checks;
};

const isCaseList = (value: unknown): value is [Case, ...Case[]] =>
  Array.isArray(value) && value.length > 0 && value.every(isCase);

const isSuite = (value: unknown): value is Suite =>
  isRecord(value) && isText(value.skill) && isCaseList(value.cases);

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
