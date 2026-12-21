import { createHash } from 'node:crypto';

import { Effect, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { bundleSkill, readSource } from '../../../src/guidance.ts';

class InvalidBundle extends Schema.TaggedError<InvalidBundle, { readonly brand: unique symbol }>()(
  'InvalidBundle',
  { message: Schema.String },
) {}

// A hash of any JSON value that does not depend on key order.
export const digest = (value: unknown): string => {
  const encoded = JSON.stringify(value, (_, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return item;
    }

    const fields = Object.entries(item).toSorted(([left], [right]) => {
      if (left === right) {
        return 0;
      }

      return left < right ? -1 : 1;
    });

    return Object.fromEntries(fields);
  });

  return createHash('sha256').update(encoded).digest('hex');
};

const git = Effect.fn('git')(function* (root: string, args: string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const output = yield* spawner.string(ChildProcess.make('git', args, { cwd: root }));

  if (!output) {
    return yield* new InvalidBundle({ message: 'Cannot read ' + args.join(' ') });
  }

  return output;
});

const committedSource = Effect.fn('committedSource')(function* (
  root: string,
  revision: string,
  source: string,
) {
  const entry = yield* git(root, ['ls-tree', revision, '--', source]);

  if (!/^100(?:644|755) blob /u.test(entry)) {
    return yield* new InvalidBundle({
      message: 'Linked guidance must be a regular file: ' + source,
    });
  }

  return yield* git(root, ['show', revision + ':' + source]);
});

// A skill's installable files at a commit, or at the working tree for `worktree`.
export const load = Effect.fn('load')(function* (root: string, ref: string, name: string) {
  const worktree = ref === 'worktree';

  const revision = worktree
    ? ref
    : (yield* git(root, ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'])).trim();

  const loaded = worktree
    ? yield* bundleSkill(name, (source) => readSource(root, source))
    : yield* bundleSkill(name, (source) => committedSource(root, revision, source));

  const { bundle, description } = loaded;

  return { revision, bundle, description, hash: digest(bundle) };
});
