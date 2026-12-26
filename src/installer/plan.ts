import { createHash } from 'node:crypto';

type Records = Record<string, string>;

type Plan =
  | { action: 'conflict'; paths: string[] }
  | { action: 'foreign' }
  // `record` means the files already match and only the manifest is behind.
  | { action: 'record' | 'unchanged'; desired: Records }
  | {
      action: 'add' | 'update';
      desired: Records;
      writes: { file: string; previous: string | undefined; text: string | undefined }[];
    };

// Skills that need a service most people lack, so an install adds them only on request.
export const optionalSkills = ['tickets'] as const;

export type OptionalSkill = (typeof optionalSkills)[number];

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
  const owned = previous ?? {};
  const hashes = Object.entries(bundle).map(([file, text]) => [file, checksum(text)] as const);
  const desired: Records = Object.fromEntries(hashes);
  const paths = [...new Set([...Object.keys(owned), ...Object.keys(desired)])];
  const overlap = collision(paths);

  if (overlap !== undefined) {
    return { action: 'conflict', paths: [overlap] };
  }

  // An interrupted install can leave a complete new skill that the manifest does not list yet.
  if (previous === undefined && kind !== undefined) {
    const found = [...paths, ...observed.keys()];
    const complete = found.every((file) => observed.get(file) === desired[file]);

    return complete ? { action: 'record', desired } : { action: 'foreign' };
  }

  if (previous !== undefined && kind !== 'Directory') {
    return { action: 'conflict', paths: [''] };
  }

  // A file that already matches the bundle was written by an install that stopped before the manifest.
  const conflicts = paths.filter(
    (file) => observed.get(file) !== owned[file] && observed.get(file) !== desired[file],
  );

  if (conflicts.length > 0) {
    return { action: 'conflict', paths: conflicts };
  }

  const writes = paths
    .filter((file) => observed.get(file) !== desired[file])
    .map((file) => ({ file, previous: observed.get(file) ?? undefined, text: bundle[file] }));

  if (previous === undefined) {
    return { action: 'add', desired, writes };
  }

  if (writes.length > 0) {
    return { action: 'update', desired, writes };
  }

  return { action: changes(owned, desired).length === 0 ? 'unchanged' : 'record', desired };
};

// Decides for a skill nobody chose. One that already matches counts as installed, like any other.
export const withholdOptional = (name: string, plan: Plan): Plan | { action: 'optional' } =>
  optionalSkills.some((optional) => optional === name) && plan.action !== 'record'
    ? { action: 'optional' }
    : plan;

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
