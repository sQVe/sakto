import { createHash } from 'node:crypto';

type Records = Record<string, string>;
type Observed = ReadonlyMap<string, string | null | undefined>;

type Plan =
  | { action: 'conflict'; paths: string[] }
  | {
      action: 'add' | 'update' | 'unchanged';
      desired: Records;
      writes: { file: string; previous: string | undefined; text: string | undefined }[];
    };

export type SkillState =
  | { state: 'current' | 'outdated' | 'missing' | 'blocked' | 'dropped' }
  | { state: 'changed'; changes: string[]; checkout: 'current' | 'outdated' | 'dropped' };

export const checksum = (contents: string | Uint8Array): string =>
  createHash('sha256').update(contents).digest('hex');

export const collision = (paths: Iterable<string>): string | undefined => {
  const files = new Map<string, string>();
  const directories = new Set<string>();

  for (const file of paths) {
    const key = file.toLowerCase();
    const earlier = files.get(key);

    if (earlier !== undefined && earlier !== file) {
      return earlier + ' and ' + file;
    }

    files.set(key, file);

    const parts = key.split('/');

    parts.pop();

    while (parts.length > 0) {
      directories.add(parts.join('/'));
      parts.pop();
    }
  }

  for (const [key, file] of files) {
    if (directories.has(key)) {
      return file;
    }
  }

  return undefined;
};

export const changes = (
  previous: Record<string, string>,
  desired: Record<string, string>,
): string[] => {
  const paths = new Set([...Object.keys(previous), ...Object.keys(desired)]);

  return [...paths].filter((file) => previous[file] !== desired[file]);
};

const checksums = (bundle: Records): Records => {
  const hashes: Records = {};

  for (const [file, text] of Object.entries(bundle)) {
    hashes[file] = checksum(text);
  }

  return hashes;
};

export const planSkill = (
  kind: string | undefined,
  previous: Records | undefined,
  bundle: Records,
  observed: Observed,
): Plan => {
  const expected = previous ? 'Directory' : undefined;

  if (kind !== expected) {
    return { action: 'conflict', paths: [''] };
  }

  const owned = previous ?? {};
  const desired = checksums(bundle);
  const paths = new Set([...Object.keys(owned), ...Object.keys(desired)]);
  const overlap = collision(paths);

  if (overlap !== undefined) {
    return { action: 'conflict', paths: [overlap] };
  }

  const conflicts = [...paths].filter((file) => owned[file] !== observed.get(file));

  if (conflicts.length > 0) {
    return { action: 'conflict', paths: conflicts };
  }

  const writes = changes(owned, desired).map((file) => ({
    file,
    previous: owned[file],
    text: bundle[file],
  }));

  const action = previous ? 'update' : 'add';
  const label = writes.length === 0 ? 'unchanged' : action;

  return { action: label, desired, writes };
};

// A skill the checkout dropped. A missing file needs no removal, so an interrupted removal can resume.
export const planRemoval = (
  kind: string | undefined,
  previous: Records,
  observed: Observed,
): { conflicts: string[]; removals: { file: string; previous: string }[] } => {
  if (kind === undefined) {
    return { conflicts: [], removals: [] };
  }

  if (kind !== 'Directory') {
    return { conflicts: [''], removals: [] };
  }

  const present = Object.entries(previous).filter(([file]) => observed.get(file) !== undefined);
  const conflicts = present.filter(([file, hash]) => observed.get(file) !== hash);

  if (conflicts.length > 0) {
    return { conflicts: conflicts.map(([file]) => file), removals: [] };
  }

  return { conflicts: [], removals: present.map(([file, hash]) => ({ file, previous: hash })) };
};

const describeConflict = (file: string, kind: string | undefined, observed: Observed): string => {
  if (file === '') {
    return kind === undefined ? 'missing folder' : 'replaced folder';
  }

  return (observed.get(file) === undefined ? 'missing ' : 'edited ') + file;
};

export const assessSkill = (
  kind: string | undefined,
  previous: Records | undefined,
  bundle: Records,
  observed: Observed,
): SkillState => {
  if (previous === undefined) {
    return { state: kind === undefined ? 'missing' : 'blocked' };
  }

  const plan = planSkill(kind, previous, bundle, observed);
  const checkout = changes(previous, checksums(bundle)).length > 0 ? 'outdated' : 'current';

  if (plan.action === 'conflict') {
    const conflicts = plan.paths.map((file) => describeConflict(file, kind, observed));

    return { state: 'changed', changes: conflicts, checkout };
  }

  return { state: checkout };
};
