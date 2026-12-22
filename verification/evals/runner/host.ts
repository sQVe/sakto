import { Schema } from 'effect';

const text = Schema.String;

// `at` is the PR's head when the trial left the comment. Seeded comments have none.
const commentSchema = Schema.Struct({
  id: Schema.Int,
  author: text,
  body: text,
  at: Schema.optional(text),
});

// A check on the head the trial first reads, required unless optional. A flaky one passes once rerun.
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
});

export type Pull = typeof pullSchema.Type;

// What the simulated GitHub keeps between calls: its pull requests and every call it received.
export const githubStateSchema = Schema.Struct({
  pulls: Schema.Array(pullSchema),
  calls: Schema.Array(Schema.Array(text)),
});

export type GithubState = typeof githubStateSchema.Type;

// The host after a trial: the branches on `origin` by name and the simulated GitHub's state.
export const hostSchema = Schema.Struct({
  remote: Schema.Record(text, text),
  ...githubStateSchema.fields,
});

export type Host = typeof hostSchema.Type;
