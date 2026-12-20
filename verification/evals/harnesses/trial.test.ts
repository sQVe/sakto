import { NodeServices } from '@effect/platform-node';
import { it } from '@effect/vitest';
import { ConfigProvider, Effect, FileSystem, Redacted } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { expect } from 'vitest';

import { exportCase } from '../investigate/export.ts';
import { prepare } from '../prepare.ts';
import { record } from '../session.ts';
import { codex } from './codex.ts';
import { smoke, trial } from './trial.ts';

const group = Effect.gen(function* () {
  const suite = { name: 'investigate', cases: [exportCase] };
  const selection = yield* prepare(['--base', 'worktree'], suite, [codex], '.');
  const [prepared] = selection.groups;

  if (!prepared) {
    throw new Error('Missing export group');
  }

  return prepared;
});

it.live('rejects a stale fixture before launching any process', () =>
  Effect.gen(function* () {
    const prepared = yield* group;
    let launches = 0;

    const spawner = ChildProcessSpawner.make(() => {
      launches++;

      return Effect.die('Unexpected launch');
    });

    const plan = { ...prepared.plan, fixtureHash: 'stale' };

    const failure = yield* smoke({ ...prepared, plan }, 'base').pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.flip,
    );

    expect(String(failure)).toContain('Snapshot differs from planned files');
    expect(launches).toBe(0);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('passes only the selected synthetic key to the provider and isolates tool settings', () =>
  Effect.gen(function* () {
    const prepared = yield* group;
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped();
    const real = yield* ChildProcessSpawner.ChildProcessSpawner;
    const launches: ChildProcess.StandardCommand[] = [];

    const fake = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command)) {
        return Effect.die('Unexpected pipeline');
      }

      launches.push(command);

      const output =
        launches.length === 1 ? 'version' : 'investigate: ' + prepared.base.description;

      return real.spawn(ChildProcess.make('printf', ['%s', output]));
    });

    const provider = ConfigProvider.fromUnknown({
      PATH: '/bin',
      CODEX_API_KEY: 'synthetic-marker',
      OTHER: 'excluded',
    });

    const adapter = {
      ...codex,
      name: 'synthetic',
      credential: { kind: 'key' as const, variable: 'CODEX_API_KEY' },
    };

    const identity = { ...prepared.plan, cliVersion: 'version' };

    const result = yield* record(directory, 'example', (save) =>
      trial({ ...prepared, adapter }, 'base', identity, save),
    ).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fake),
      Effect.provide(ConfigProvider.layer(provider)),
    );

    expect(launches).toHaveLength(3);

    for (const command of launches) {
      expect(command.options.extendEnv).toBe(false);
      expect(command.options.env).not.toHaveProperty('OTHER');
      expect(JSON.stringify(command)).not.toContain('synthetic-marker');
    }

    const [version, catalog, live] = launches;
    expect(version?.options.env).not.toHaveProperty('CODEX_API_KEY');
    expect(catalog?.options.env).not.toHaveProperty('CODEX_API_KEY');
    expect(Redacted.isRedacted(live?.options.env?.CODEX_API_KEY)).toBe(true);
    expect(live?.args).toContain('shell_environment_policy.inherit="none"');
    expect(JSON.stringify(result)).not.toContain('synthetic-marker');
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live('reports the adapter, side, case, exit and stderr for a missing smoke payload', () =>
  Effect.gen(function* () {
    const prepared = yield* group;
    const real = yield* ChildProcessSpawner.ChildProcessSpawner;
    const directories: string[] = [];

    const fake = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command)) {
        return Effect.die('Unexpected pipeline');
      }

      directories.push(JSON.stringify(command.args[1]));

      if (directories.length === 3) {
        return real.spawn(ChildProcess.make('sh', ['-c', 'echo unavailable >&2; exit 1']));
      }

      const output =
        directories.length === 1 ? 'version' : 'investigate: ' + prepared.base.description;

      return real.spawn(ChildProcess.make('printf', ['%s', output]));
    });

    const failure = yield* smoke(prepared, 'base').pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fake),
      Effect.flip,
    );

    expect(String(failure)).toContain(
      'Invalid smoke JSON for codex base export exit 1 unavailable',
    );

    expect(directories[2]).not.toBe(directories[0]);
  }).pipe(Effect.provide(NodeServices.layer)),
);
