import { createHash } from 'node:crypto';

type Records = Record<string, string>;

type Plan =
  | { action: 'conflict'; paths: string[] }
  | {
      action: 'add' | 'update' | 'unchanged';
      desired: Records;
      writes: { file: string; previous: string | undefined; text: string | undefined }[];
    };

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

export const planSkill = (
  kind: string | undefined,
  previous: Records | undefined,
  bundle: Records,
  observed: ReadonlyMap<string, string | null | undefined>,
): Plan => {
  const expected = previous ? 'Directory' : undefined;

  if (kind !== expected) {
    return { action: 'conflict', paths: [''] };
  }

  const owned = previous ?? {};
  const desired: Records = {};

  for (const [file, text] of Object.entries(bundle)) {
    desired[file] = checksum(text);
  }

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
  observed: ReadonlyMap<string, string | null | undefined>,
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
