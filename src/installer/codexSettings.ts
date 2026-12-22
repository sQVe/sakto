import { Effect, FileSystem, Path, Schema } from 'effect';
import { Toml } from 'effect/encoding';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { hiddenSkills, quote, unverified } from './finding.ts';
import type { Finding } from './finding.ts';
import { listSubfolders, readSettings, resolvePath } from './settingsFile.ts';

const switchable = Schema.Struct({ enabled: Schema.optionalKey(Schema.Boolean) });

const configSchema = Schema.Struct({
  features: Schema.optionalKey(
    Schema.Struct({ omit_skill_descriptions: Schema.optionalKey(Schema.Boolean) }),
  ),
  plugins: Schema.optionalKey(Schema.Record(Schema.String, switchable)),
  skills: Schema.optionalKey(
    Schema.Struct({
      bundled: Schema.optionalKey(switchable),
      config: Schema.optionalKey(
        Schema.Array(
          Schema.Struct({
            name: Schema.optionalKey(Schema.String),
            path: Schema.optionalKey(Schema.String),
            enabled: Schema.optionalKey(Schema.Boolean),
          }),
        ),
      ),
    }),
  ),
});

type CodexConfig = typeof configSchema.Type;

const decodeConfig = Schema.decodeUnknownEffect(configSchema);

// Codex creates files in its home when it runs, so ask for the default from an empty one.
const readDefault = Effect.fn('readDefault')(
  function* () {
    const files = yield* FileSystem.FileSystem;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const home = yield* files.makeTempDirectoryScoped();

    const command = ChildProcess.make('codex', ['features', 'list'], {
      env: { CODEX_HOME: home },
      extendEnv: true,
      stdin: 'ignore',
      stderr: 'ignore',
      forceKillAfter: '2 seconds',
    });

    const list = yield* spawner.string(command);

    return /^omit_skill_descriptions\s.*\b(true|false)\s*$/mu.exec(list)?.[1];
  },
  Effect.scoped,
  Effect.timeout('20 seconds'),
  Effect.orElseSucceed(() => undefined),
);

const checkDescriptions = Effect.fn('checkDescriptions')(function* (
  directory: string,
  config: CodexConfig,
) {
  const explicit = config.features?.omit_skill_descriptions;
  const omitted = explicit === undefined ? yield* readDefault() : String(explicit);
  const fix = 'CODEX_HOME=' + quote(directory) + ' codex features disable omit_skill_descriptions';
  const findings: Finding[] = [];

  if (omitted === undefined) {
    findings.push({
      ...unverified('whether Codex shows skill descriptions'),
      fix: 'set omit_skill_descriptions = false under [features] in ' + directory + '/config.toml',
    });
  }

  if (omitted === 'true') {
    findings.push({ level: 'problem', message: 'skill descriptions are hidden', fix });
  }

  return findings;
});

// Codex loads a skill without a readable name under its folder's name.
const readSkillName = Effect.fn('readSkillName')(function* (file: string, folder: string) {
  const files = yield* FileSystem.FileSystem;
  const text = yield* files.readFileString(file).pipe(Effect.orElseSucceed(() => ''));
  const header = /^---\r?\n(.*?)\r?\n---/su.exec(text)?.[1] ?? '';

  return /^name:[ \t]*["']?([\w-]+)["']?[ \t]*(?:#.*)?\r?$/mu.exec(header)?.[1] ?? folder;
});

// Codex loads only the newest cached version.
const readPluginSkills = Effect.fn('readPluginSkills')(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const versions = yield* listSubfolders(root);

  const version = versions
    .toSorted((left, right) => left.localeCompare(right, 'en', { numeric: true }))
    .at(-1);

  const found: { name: string; file: string }[] = [];

  if (version === undefined) {
    return found;
  }

  const skills = path.join(root, version, 'skills');

  for (const folder of yield* listSubfolders(skills)) {
    const file = path.join(skills, folder, 'SKILL.md');

    if (yield* files.exists(file)) {
      const name = yield* readSkillName(file, folder);

      found.push({ name: path.basename(root) + ':' + name, file: yield* files.realPath(file) });
    }
  }

  return found;
});

// Codex records a plugin installed from its remote catalog beside the versions, not in the config.
const findPlugins = Effect.fn('findPlugins')(function* (cache: string, config: CodexConfig) {
  const files = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const listed = config.plugins ?? {};
  const roots: string[] = [];

  for (const marketplace of yield* listSubfolders(cache)) {
    if (!marketplace.startsWith('openai-')) {
      continue;
    }

    for (const plugin of yield* listSubfolders(path.join(cache, marketplace))) {
      const root = path.join(cache, marketplace, plugin);
      const entry = listed[plugin + '@' + marketplace];
      const remote = yield* files.exists(path.join(root, '.codex-remote-plugin-install.json'));
      const installed = entry !== undefined || remote;

      if (installed && entry?.enabled !== false) {
        roots.push(root);
      }
    }
  }

  return roots;
});

// An entry can name a skill or point at its file. A later entry replaces an earlier one.
const readDisabled = Effect.fn('readDisabled')(function* (home: string, config: CodexConfig) {
  const disabled = new Set<string>();

  for (const { name, path, enabled } of config.skills?.config ?? []) {
    const key = path === undefined ? name : yield* resolvePath(home, path);

    if (key === undefined) {
      continue;
    }

    if (enabled === false) {
      disabled.add(key);
    } else {
      disabled.delete(key);
    }
  }

  return disabled;
});

const checkPlugins = Effect.fn('checkPlugins')(function* (
  directory: string,
  config: CodexConfig,
  disabled: ReadonlySet<string>,
) {
  const path = yield* Path.Path;
  const competing = new Set<string>();

  for (const root of yield* findPlugins(path.join(directory, 'plugins/cache'), config)) {
    for (const skill of yield* readPluginSkills(root)) {
      if (!disabled.has(skill.name) && !disabled.has(skill.file)) {
        competing.add(skill.name);
      }
    }
  }

  if (competing.size === 0) {
    return [];
  }

  return [
    {
      level: 'warning',
      message: 'bundled plugin skills may be on: ' + [...competing].join(', '),
      fix:
        'add a [[skills.config]] entry with its name and enabled = false for each to ' +
        path.join(directory, 'config.toml'),
    } satisfies Finding,
  ];
});

export const checkCodex = Effect.fn('checkCodex')(function* (
  home: string,
  directory: string,
  skillFolders: readonly string[],
  skills: readonly string[],
) {
  const path = yield* Path.Path;
  const file = path.join(directory, 'config.toml');
  const text = yield* readSettings(file);
  const document = yield* Effect.fromResult(Toml.parse(text ?? ''));
  const config = yield* decodeConfig(document);
  const disabled = yield* readDisabled(home, config);
  const folders = yield* Effect.forEach(skillFolders, (folder) => resolvePath(home, folder));

  const isHidden = (name: string) =>
    disabled.has(name) ||
    folders.some((folder) => disabled.has(path.join(folder, name, 'SKILL.md')));

  const removal = 'remove their [[skills.config]] entries from ' + file;
  const findings = yield* checkDescriptions(directory, config);

  findings.push(...hiddenSkills(skills.filter(isHidden), removal));

  if (config.skills?.bundled?.enabled !== false) {
    findings.push({
      level: 'warning',
      message: "bundled system skills are on and compete with sakto's",
      fix: 'set enabled = false under [skills.bundled] in ' + file,
    });
  }

  const plugins = yield* checkPlugins(directory, config, disabled).pipe(
    Effect.orElseSucceed((): Finding[] => [
      { level: 'warning', message: 'could not list the skills of bundled plugins' },
    ]),
  );

  return [...findings, ...plugins];
});
