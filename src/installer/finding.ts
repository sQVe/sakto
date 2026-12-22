export interface Finding {
  level: 'ok' | 'warning' | 'problem' | 'could not verify';
  message: string;
  fix?: string;
}

export const unverified = (message: string): Finding => ({ level: 'could not verify', message });

export const quote = (value: string): string =>
  /^[\w./@-]+$/u.test(value) ? value : "'" + value.replaceAll("'", "'\\''") + "'";

export const hiddenSkills = (names: readonly string[], fix: string): Finding[] =>
  names.length === 0
    ? []
    : [{ level: 'problem', message: 'settings hide sakto skills: ' + names.join(', '), fix }];

// Warnings leave the choice to the user, so they never fail the check.
export const fails = ({ level }: Finding): boolean =>
  level === 'problem' || level === 'could not verify';
