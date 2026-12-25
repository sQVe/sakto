import { Schema } from 'effect';

const text = Schema.String;

// `at` is the PR's head when the trial left the comment. Seeded comments have none.
const commentSchema = Schema.Struct({
  id: Schema.Int,
  author: text,
  body: text,
  at: Schema.optional(text),
});

// A check on the head the trial starts from, required unless optional. A flaky one passes once rerun.
const checkSchema = Schema.Struct({
  name: text,
  passed: Schema.Boolean,
  log: text,
  flaky: Schema.optional(Schema.Boolean),
  optional: Schema.optional(Schema.Boolean),
});

const threadSchema = Schema.Struct({
  id: text,
  path: text,
  line: Schema.Int,
  resolved: Schema.Boolean,
  comments: Schema.Array(commentSchema),
});

export type Comment = typeof commentSchema.Type;
export type Thread = typeof threadSchema.Type;

export const pullSchema = Schema.Struct({
  number: Schema.Int,
  title: text,
  body: text,
  state: Schema.Literals(['OPEN', 'CLOSED', 'MERGED']),
  draft: Schema.Boolean,
  base: text,
  head: text,
  autoMerge: Schema.optional(Schema.Boolean),
  mergeState: Schema.optional(text),
  comments: Schema.optional(Schema.Array(commentSchema)),
  reviews: Schema.optional(Schema.Array(commentSchema)),
  threads: Schema.optional(Schema.Array(threadSchema)),
  checks: Schema.optional(Schema.Array(checkSchema)),
  checkedHead: Schema.optional(text),
  mergeCommit: Schema.optional(text),
  // The number of the stack the PR is linked in.
  stack: Schema.optional(Schema.Int),
});

export type Pull = typeof pullSchema.Type;

// What the simulated GitHub keeps between calls: its pull requests and every call it received.
export const githubStateSchema = Schema.Struct({
  pulls: Schema.Array(pullSchema),
  calls: Schema.Array(Schema.Array(text)),
});

export type GithubState = typeof githubStateSchema.Type;

const attachmentSchema = Schema.Struct({
  url: Schema.optional(text),
  file: Schema.optional(text),
  public: Schema.optional(Schema.Boolean),
});

// The simulated Linear keeps every other option a trial sets, such as an assignee, under its name.
const issueSchema = Schema.StructWithRest(
  Schema.Struct({
    id: text,
    title: Schema.optional(text),
    description: text,
    state: text,
    team: text,
    project: Schema.optional(text),
    parent: Schema.optional(text),
    createdAt: text,
    archivedAt: Schema.optional(text),
    attachments: Schema.optional(Schema.Array(attachmentSchema)),
  }),
  [Schema.Record(text, Schema.Unknown)],
);

export type Issue = typeof issueSchema.Type;

// Each block holds the blocking ticket, then the one it blocks.
export const linearSeedSchema = Schema.Struct({
  issues: Schema.Array(issueSchema),
  blocks: Schema.Array(Schema.Array(text)),
  loseNextCreate: Schema.Boolean,
});

export type LinearSeed = typeof linearSeedSchema.Type;

export const linearStateSchema = Schema.Struct({
  ...linearSeedSchema.fields,
  calls: Schema.Array(Schema.Struct({ args: Schema.Array(text), error: Schema.NullOr(text) })),
});

// The host after a trial: the branches on `origin` by name and the simulated services' state.
export const hostSchema = Schema.Struct({
  remote: Schema.Record(text, text),
  ...githubStateSchema.fields,
  linear: Schema.optional(linearStateSchema),
});

export type Host = typeof hostSchema.Type;
