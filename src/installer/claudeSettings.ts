import { Effect, Schema } from 'effect';

import { hiddenSkills } from './finding.ts';
import type { Finding } from './finding.ts';
import { readSettings } from './settingsFile.ts';

const visibility = Schema.Literals(['on', 'name-only', 'user-invocable-only', 'off']);

const settingsSchema = Schema.Struct({
  disableBundledSkills: Schema.optionalKey(Schema.Boolean),
  syncClaudeAiSkills: Schema.optionalKey(Schema.Boolean),
  skillOverrides: Schema.optionalKey(Schema.Record(Schema.String, visibility)),
});

const decode = Schema.decodeEffect(Schema.fromJsonString(settingsSchema));

export const checkClaude = Effect.fn('checkClaude')(function* (
  directory: string,
  skills: readonly string[],
) {
  const file = directory + '/settings.json';
  const settings = yield* decode((yield* readSettings(file)) ?? '{}');
  const overrides = settings.skillOverrides ?? {};
  const hidden = skills.filter((name) => (overrides[name] ?? 'on') !== 'on');
  const findings = hiddenSkills(hidden, 'remove them from "skillOverrides" in ' + file);

  if (settings.disableBundledSkills !== true) {
    findings.push({
      level: 'warning',
      message: "bundled skills are on and compete with sakto's",
      fix: 'set "disableBundledSkills": true in ' + file,
    } satisfies Finding);
  }

  if (settings.syncClaudeAiSkills !== false) {
    findings.push({
      level: 'warning',
      message: "skills synced from claude.ai are on and compete with sakto's",
      fix:
        'set "syncClaudeAiSkills": false in ' +
        file +
        ', which also stops skills you added on claude.ai',
    });
  }

  // `disableBundledSkills` leaves this skill on.
  const authoring = overrides['plugin-authoring'] ?? 'on';

  if (authoring === 'on' || authoring === 'name-only') {
    findings.push({
      level: 'warning',
      message: "the bundled plugin-authoring skill is on and competes with sakto's",
      fix: 'set "skillOverrides": {"plugin-authoring": "off"} in ' + file,
    });
  }

  return findings;
});
