import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { expect } from 'vitest';

import { fixture } from './checkout.ts';

const write = Effect.fn('write')(function* (target: string, text: string) {
  const files = yield* FileSystem.FileSystem;

  yield* files.makeDirectory(target.slice(0, target.lastIndexOf('/')), { recursive: true });
  yield* files.writeFileString(target, text);
});

const profiles = Effect.fn('profiles')(function* () {
  const { run, sakto, home, files } = yield* fixture();

  for (const folder of ['.claude', '.agents', '.gemini/config']) {
    yield* run('-d', home + '/' + folder + '/skills');
  }

  const check = Effect.fn('check')(function* () {
    const { output, error, status } = yield* sakto('check');
    const section: Record<string, string> = {};

    for (const text of output.split('\n\n')) {
      section[text.slice(0, text.indexOf(' ('))] = text;
    }

    return { error, status, section };
  });

  return { check, home, files };
});

const quietClaude =
  '{"disableBundledSkills": true, "syncClaudeAiSkills": false, "skillOverrides": {"plugin-authoring": "off"}}';

it.live(
  'judges Claude Code settings',
  () =>
    Effect.gen(function* () {
      const { check, home } = yield* profiles();
      const settings = home + '/.claude/settings.json';
      const defaults = yield* check();

      expect(defaults.status).toBe(0);
      expect(defaults.section['~/.claude']).toContain('warning: bundled skills are on');
      expect(defaults.section['~/.claude']).toContain('warning: skills synced from claude.ai');
      expect(defaults.section['~/.claude']).toContain('plugin-authoring');
      expect(defaults.section['~/.claude']).toContain(settings);

      yield* write(settings, quietClaude);
      const quiet = yield* check();

      expect(quiet).toMatchObject({ status: 0, error: '' });
      expect(quiet.section['~/.claude']).toContain('ok: settings');
      expect(quiet.section['~/.claude']).not.toContain('warning');

      yield* write(settings, quietClaude.replace('"plugin-authoring"', '"plain"'));
      const hidden = yield* check();

      expect(hidden.status).toBe(1);
      expect(hidden.section['~/.claude']).toContain('problem: settings hide sakto skills: plain');

      for (const text of ['{"token": "hush"', '{"disableBundledSkills": "hush"}']) {
        yield* write(settings, text);
        const unknown = yield* check();

        expect(unknown.status).toBe(1);
        expect(unknown.section['~/.claude']).toContain('could not verify: ' + settings);
        expect(unknown.section['~/.claude']).not.toContain('warning');
        expect(unknown.section['~/.claude']).not.toContain('hush');
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  30000,
);

const quietCodex = `
[features]
omit_skill_descriptions = false

[plugins."pdf@openai-primary-runtime"]
enabled = true

[plugins."off@openai-bundled"]
enabled = false

[plugins."mine@my-marketplace"]
enabled = true

[skills.bundled]
enabled = false

[[skills.config]]
name = "pdf:PDF"
enabled = false
`;

it.live(
  'judges Codex settings',
  () =>
    Effect.gen(function* () {
      const { check, home, files } = yield* profiles();
      const config = home + '/.codex/config.toml';
      const cache = home + '/.codex/plugins/cache/';
      const skill = '/1.0/skills/any/SKILL.md';
      yield* write(cache + 'openai-primary-runtime/pdf' + skill, '---\nname: "PDF"\n---\n');
      yield* write(cache + 'openai-bundled/off' + skill, '---\nname: off\n---\n');
      yield* write(cache + 'my-marketplace/mine' + skill, '---\nname: mine\n---\n');
      yield* write(config, quietCodex);
      const quiet = yield* check();

      expect(quiet).toMatchObject({ status: 0, error: '' });
      expect(quiet.section['~/.codex']).toContain('ok: settings');

      const byPath = 'path = "' + cache + 'openai-primary-runtime/pdf' + skill + '"';
      yield* write(config, quietCodex.replace('name = "pdf:PDF"', byPath));
      expect((yield* check()).section['~/.codex']).not.toContain('warning');

      const [settings = ''] = quietCodex.split('[skills.bundled]');
      yield* write(config, settings);
      const loud = yield* check();

      expect(loud.status).toBe(0);
      expect(loud.section['~/.codex']).toContain('warning: bundled system skills are on');

      expect(loud.section['~/.codex']).toContain(
        'warning: bundled plugin skills may be on: pdf:PDF',
      );

      expect(loud.section['~/.codex']).not.toContain('mine:mine');
      expect(loud.section['~/.codex']).not.toContain('off:off');

      yield* write(config, quietCodex.replace('pdf:PDF', 'plain'));

      expect((yield* check()).section['~/.codex']).toContain(
        'problem: settings hide sakto skills: plain',
      );

      yield* write(config, quietCodex.replace('descriptions = false', 'descriptions = true'));
      const omitted = yield* check();

      expect(omitted.status).toBe(1);
      expect(omitted.section['~/.codex']).toContain('problem: skill descriptions are hidden');

      expect(omitted.section['~/.codex']).toContain(
        'CODEX_HOME=' + home + '/.codex codex features disable omit_skill_descriptions',
      );

      yield* write(config, 'features = 3');
      expect((yield* check()).section['~/.codex']).toContain('could not verify: ' + config);

      const codex = home + '/bin/codex';
      yield* write(config, quietCodex.replace('omit_skill_descriptions = false', ''));

      for (const [reply, expected] of [
        ['omit_skill_descriptions  stable  true', 'problem: skill descriptions are hidden'],
        ['omit_skill_descriptions  stable  false', 'ok: settings'],
        ['something else', 'could not verify: whether Codex shows skill descriptions'],
      ]) {
        yield* write(codex, '#!/bin/sh\ntouch "$CODEX_HOME/state"\necho "' + reply + '"\n');
        yield* files.chmod(codex, 0o755);
        expect((yield* check()).section['~/.codex']).toContain(expected);
        expect(yield* files.exists(home + '/.codex/state')).toBe(false);
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  60000,
);

it.live(
  'judges Antigravity settings, also in the profile T3 Code runs',
  () =>
    Effect.gen(function* () {
      const { check, home } = yield* profiles();
      const provider = home + '/.t3/userdata/providers/antigravity/id';
      const t3 = '~/.t3/userdata/providers/antigravity/id/config';
      const builtin = '/builtin/skills/';
      const exclude = JSON.stringify([builtin + 'memory']);
      const entries = JSON.stringify([{ path: home + '/.gemini/config/skills' }]);
      const settings = '{"entries": ' + entries + ', "exclude": ' + exclude + '}';

      expect((yield* check()).section['~/.gemini/config']).toContain(
        'warning: could not list built-in skills',
      );

      yield* write(home + '/.gemini/antigravity-cli/builtin/skills/memory/SKILL.md', '');
      yield* write(home + '/.gemini/antigravity-cli/builtin/skills/theme/SKILL.md', '');
      yield* write(home + '/.gemini/config/skills.json', '{"exclude": ' + exclude + '}');
      yield* write(provider + '/antigravity-acp/builtin/skills/memory/SKILL.md', '');
      yield* write(provider + '/config/skills.json', settings);
      const result = yield* check();

      expect(result.status).toBe(0);
      const own = result.section['~/.gemini/config'];
      expect(own).toContain('warning: built-in skills may be on: theme');
      expect(own).toContain('/builtin/skills/<name>');
      expect(result.section[t3]).toContain('ok: uses the skills in ~/.gemini/config/skills');
      expect(result.section[t3]).toContain('ok: settings');

      yield* write(provider + '/config/skills.json', '{"exclude": ' + exclude + '}');
      const unlinked = yield* check();

      expect(unlinked.status).toBe(1);
      expect(unlinked.section[t3]).toContain('problem: not installed');

      const install = 'pnpm sakto install -d ' + home + '/.gemini/config/skills';
      expect(unlinked.section[t3]).not.toContain(install);

      yield* write(provider + '/config/skills.json', '{"exclude": "all"}');
      expect((yield* check()).section[t3]).toContain('could not verify: ' + provider);
    }).pipe(Effect.provide(NodeServices.layer)),
  30000,
);

it.live(
  'finds sakto skills that Antigravity settings hide, and compares folders only T3 Code reads',
  () =>
    Effect.gen(function* () {
      const { run, sakto, home, files } = yield* fixture();
      const provider = home + '/.t3/userdata/providers/antigravity/id';
      const settings = provider + '/config/skills.json';
      yield* write(home + '/.t3/userdata/providers/antigravity/.DS_Store', '');
      yield* write(provider + '/antigravity-acp/builtin/skills/memory/SKILL.md', '');
      yield* write(settings, '{"exclude": ["memory"]}');
      const absent = yield* sakto('check');

      expect(absent.output).toContain('pnpm sakto install -d ' + home + '/.gemini/config/skills');
      expect(absent.output).not.toContain('DS_Store');

      yield* run('-d', home + '/elsewhere');

      for (const [filter, hidden] of [
        ['"exclude": ["plain"]', 'plain'],
        ['"exclude": ["elsewhere/plain"]', 'plain'],
        ['"include_only": ["plain"]', 'inspect'],
      ]) {
        const entry = '{"path": "~/elsewhere/", ' + filter + '}';
        yield* write(settings, '{"exclude": ["memory"], "entries": [' + entry + ']}');
        const result = yield* sakto('check');

        expect(result.status).toBe(1);
        expect(result.output).toContain('ok: 2 skills match');
        expect(result.output).toContain('settings hide sakto skills: ' + hidden + '\n');
      }

      yield* write(settings, '{"exclude": ["memory"]}');
      yield* files.symlink(home + '/elsewhere', provider + '/config/skills');
      expect(yield* sakto('check')).toMatchObject({ status: 0, error: '' });

      for (const folder of ['providers', 'providers/antigravity']) {
        const target = home + '/.t3/userdata/' + folder;
        yield* files.chmod(target, 0o000);
        const locked = yield* sakto('check');
        yield* files.chmod(target, 0o755);

        expect(locked.status).toBe(1);
        expect(locked.output).toContain('(Antigravity in T3 Code)\n  could not verify: ');
      }

      const manifest = home + '/elsewhere/.sakto.json';
      const record = yield* files.readFileString(manifest);
      yield* write(manifest, '{}');
      expect((yield* sakto('check')).output).toContain('Invalid ownership manifest: ' + manifest);
      yield* write(manifest, record);

      yield* files.remove(home + '/elsewhere/plain', { recursive: true });
      const damaged = yield* sakto('check');

      expect(damaged.status).toBe(1);
      expect(damaged.output).toContain('changed: plain (missing folder)');
    }).pipe(Effect.provide(NodeServices.layer)),
  30000,
);

it.live(
  'reads Codex plugins and disabled paths the way Codex does',
  () =>
    Effect.gen(function* () {
      const { check, home, files } = yield* profiles();
      const config = home + '/.codex/config.toml';
      const cache = home + '/.codex/plugins/cache/';
      const pdf = cache + 'openai-primary-runtime/pdf/';
      const pages = cache + 'openai-curated-remote/pages';
      yield* write(pdf + '1.9/skills/old/SKILL.md', '---\nname: old\n---\n');
      yield* write(pdf + '1.10/skills/any/SKILL.md', '---\nname: PDF\n---\n');
      yield* write(pdf + '1.10/skills/broken/SKILL.md', '---\ndescription: a: b\n---\n');
      yield* files.makeDirectory(pdf + '1.10/skills/assets');
      yield* write(pdf + '1.10/skills/README.md', '');
      yield* write(pdf + 'zzz.lock', '');
      yield* write(cache + 'openai-curated-remote/notes.txt', '');
      yield* write(pages + '/1.0/skills/blank/SKILL.md', '---\nname:\ndescription: hush\n---\n');
      yield* write(pages + '/1.0/skills/bare/SKILL.md', 'Text\n---\nname: hush\n---\n');
      yield* write(pages + '/1.0/skills/write/SKILL.md', '---\nname: write # draft\n---\n');
      yield* write(cache + 'openai-curated-remote/stale/1.0/skills/a/SKILL.md', '');
      yield* write(pages + '/.codex-remote-plugin-install.json', '{}');
      yield* write(config, quietCodex);
      const { section, status } = yield* check();

      expect(status).toBe(0);

      expect(section['~/.codex']).toContain(
        'may be on: pages:bare, pages:blank, pages:write, pdf:broken\n',
      );

      const real = home + '/dotfiles/skills';
      yield* files.makeDirectory(home + '/dotfiles');
      yield* files.rename(home + '/.agents/skills', real);
      yield* files.symlink(real, home + '/.agents/skills');

      for (const folder of [real, '~/.agents/skills', home + '/.agents/skills']) {
        const entry = 'path = "' + folder + '/plain/SKILL.md"';
        yield* write(config, quietCodex.replace('name = "pdf:PDF"', entry));

        expect((yield* check()).section['~/.codex']).toContain(
          'settings hide sakto skills: plain\n',
        );
      }

      const plain = '\n[[skills.config]]\nname = "plain"\nenabled = ';
      yield* write(config, quietCodex + plain + 'false\n' + plain + 'true\n');
      expect((yield* check()).section['~/.codex']).not.toContain('hide sakto skills');
    }).pipe(Effect.provide(NodeServices.layer)),
  60000,
);
