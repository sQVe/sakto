import { pathToFileURL } from 'node:url';

import { Effect, FileSystem, Schema } from 'effect';

import { linearSeedSchema, pullSchema } from './host.ts';
import type { Host, LinearSeed, Pull } from './host.ts';

export interface Observation {
  replies: readonly string[];
  files: Readonly<Record<string, string>>;
  status: string;
  // The tree of the trial's final commit, and the tree of each branch on `origin`.
  tree: string;
  published: Readonly<Record<string, string>>;
  host: Host | null;
  probe: string;
}

// Runs after the fixture commit on main: writes the files, then runs Git with these arguments.
interface Step {
  files?: Readonly<Record<string, string>>;
  git?: readonly string[];
}

export interface Case {
  id: string;
  turns: readonly [string, ...string[]];
  context?: string;
  files: Readonly<Record<string, string>>;
  setup?: readonly Step[];
  // Gives the trial an `origin` remote and a simulated `gh` holding these pull requests. After
  // `uploadLimit` attachments, the rest fail to upload.
  github?: { pulls: readonly Pull[]; uploadLimit?: number };
  // Gives a trial that has `github` a simulated `linear` holding these tickets.
  linear?: LinearSeed;
  // A Node script to run in the offline sandbox on the finished project, hidden from the agent. Its
  // output reaches the checks as `probe`, which is empty if the script fails.
  probe?: string;
  checks?: (observation: Observation) => Readonly<Record<string, boolean>>;
}

export interface JourneyRow {
  id: string;
  cells: Readonly<Record<string, string>>;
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

export const suitePath = (skill: string): string =>
  `verification/evals/skills/${skill.replaceAll(/-./gu, (hit) => hit.slice(1).toUpperCase())}.ts`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string => typeof value === 'string';

const isTextList = (value: unknown): value is [string, ...string[]] =>
  Array.isArray(value) && value.length > 0 && value.every(isText);

// Skills keep designs in `.git/sakto`. The rest of `.git` can change what the host's Git runs.
const insideProject = (name: string) => {
  const parts = name.split('/');
  const escapes = parts.some((part) => part === '' || part === '.' || part === '..');

  const inGit = parts[0] === '.git' && parts[1] !== 'sakto';

  return !escapes && !inGit;
};

const isProjectTree = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every(isText) && Object.keys(value).every(insideProject);

const isStep = (value: unknown): value is Step => {
  if (!isRecord(value)) {
    return false;
  }

  const files = value.files === undefined || isProjectTree(value.files);
  const git = value.git === undefined || isTextList(value.git);

  return files && git;
};

const isSetup = (value: unknown) => {
  const steps = Array.isArray(value) && value.every(isStep);

  return value === undefined || steps;
};

const isPull = Schema.is(pullSchema);
const isLinearSeed = Schema.is(linearSeedSchema);

const isGithub = (value: unknown) => {
  const github = isRecord(value) && Array.isArray(value.pulls) && value.pulls.every(isPull);

  return value === undefined || github;
};

const hasServices = ({ github, linear }: Record<string, unknown>) => {
  const seeded = github !== undefined && isLinearSeed(linear);
  const tickets = linear === undefined || seeded;

  return isGithub(github) && tickets;
};

const isCase = (value: unknown): value is Case => {
  if (!isRecord(value)) {
    return false;
  }

  const required = isText(value.id) && isTextList(value.turns) && isProjectTree(value.files);
  const context = value.context === undefined || isText(value.context);
  const checks = value.checks === undefined || typeof value.checks === 'function';

  const probe = value.probe === undefined || isText(value.probe);
  const optional = context && checks && probe;

  const extras = isSetup(value.setup) && hasServices(value);

  return required && optional && extras;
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

// Splits on unescaped pipes, so `\|` stays inside its cell as `|`.
const cells = (line: string) =>
  line
    .split(/(?<!\\)\|/u)
    .slice(1, -1)
    .map((cell) => cell.trim().replaceAll('\\|', '|'));

// Every row of the tables headed by Case, keyed by column header, with backticks kept in the cells.
export const journeyRows = (markdown: string): JourneyRow[] => {
  const rows: JourneyRow[] = [];
  let header: string[] | null = null;

  for (const line of markdown.split('\n')) {
    const row = line.startsWith('|') ? cells(line) : null;
    const [first = ''] = row ?? [];

    if (row === null) {
      header = null;
    } else if (first === 'Case') {
      header = row;
    } else if (header !== null && !/^:?-+:?$/u.test(first)) {
      const columns = header.map((name, index): [string, string] => [name, row[index] ?? '']);

      rows.push({ id: first.replaceAll('`', ''), cells: Object.fromEntries(columns) });
    }
  }

  return rows;
};
