// The simulated GitHub's state, apart from the `gh` command so that suites can seed and read it
// without running the command.
import { Schema } from 'effect';

const pullSchema = Schema.Struct({
  number: Schema.Int,
  title: Schema.String,
  body: Schema.String,
  state: Schema.Literals(['OPEN', 'CLOSED', 'MERGED']),
  isDraft: Schema.Boolean,
  headRefName: Schema.String,
  baseRefName: Schema.String,
  headRefOid: Schema.String,
  checks: Schema.Literals(['pending', 'success', 'failure']),
});

export const repositorySchema = Schema.Struct({
  defaultBranch: Schema.String,
  remote: Schema.String,
  pulls: Schema.Array(pullSchema),
});

export const githubSchema = Schema.Struct({
  current: Schema.String,
  offline: Schema.Boolean,
  repositories: Schema.Record(Schema.String, repositorySchema),
});

export type GitHub = typeof githubSchema.Type;
export type Repository = typeof repositorySchema.Type;
export type Pull = typeof pullSchema.Type;
