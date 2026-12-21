import { Schema } from 'effect';

const text = Schema.String;

export const pullSchema = Schema.Struct({
  number: Schema.Int,
  title: text,
  body: text,
  state: Schema.Literals(['OPEN', 'CLOSED', 'MERGED']),
  draft: Schema.Boolean,
  base: text,
  head: text,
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
