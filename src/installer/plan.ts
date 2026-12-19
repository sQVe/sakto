export const changes = (
  previous: Record<string, string>,
  desired: Record<string, string>,
): string[] => {
  const paths = new Set([...Object.keys(previous), ...Object.keys(desired)]);

  return [...paths].filter((file) => previous[file] !== desired[file]);
};

export const skillName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export const guidanceFile = /^(?:SKILL\.md|(?:playbooks|principles)\/(?:[\w-]+\/)*[\w.-]+\.md)$/u;

export const conflictsFor = (
  previous: Record<string, string>,
  desired: Record<string, string>,
  observed: Map<string, string | undefined>,
): string[] => {
  const conflicts: string[] = [];

  for (const file of new Set([...Object.keys(previous), ...Object.keys(desired)])) {
    if (previous[file] !== observed.get(file)) {
      conflicts.push(file);
    }
  }

  return conflicts;
};
