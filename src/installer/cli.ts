import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, Option, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import metadata from '../../package.json' with { type: 'json' };
import { check } from './check.ts';
import { diagnostic } from './diagnostic.ts';
import type { Options } from './install.ts';
import { install } from './install.ts';
import { installProfiles } from './installProfiles.ts';
import { optionalSkills } from './plan.ts';

class ContradictoryFlags extends Schema.TaggedError<
  ContradictoryFlags,
  { readonly brand: unique symbol }
>()('ContradictoryFlags', { message: Schema.String }) {}

const destination = Flag.String('destination').pipe(
  Flag.withAlias('d'),
  Flag.withSchema(Schema.NonEmptyString.check(Schema.isPattern(/\S/u))),
  Flag.withDescription('Install into this folder instead of every agent found'),
  Flag.optional,
);

const dryRun = Flag.Literals('dry-run', ['true']).pipe(
  Flag.withAlias('n'),
  Flag.withOptionalValue('true'),
  Flag.map(() => true),
  Flag.withDefault(false),
  Flag.withDescription('Preview changes without writing files'),
);

const add = Flag.Literals('with', optionalSkills).pipe(
  Flag.withDescription('Add an optional skill. Later installs keep it'),
  Flag.optional,
);

const remove = Flag.Literals('without', optionalSkills).pipe(
  Flag.withDescription('Remove an optional skill'),
  Flag.optional,
);

const runInstall = Effect.fn('runInstall')(function* (
  folder: string | undefined,
  options: Options,
) {
  if (options.with !== undefined && options.with === options.without) {
    return yield* new ContradictoryFlags({
      message: 'Choose --with or --without for ' + options.with + ', not both.',
    });
  }

  return yield* folder === undefined ? installProfiles(options) : install(folder, options);
});

const flags = { destination, dryRun, with: add, without: remove };

const installCommand = Command.make('install', flags, (input) =>
  runInstall(Option.getOrUndefined(input.destination), {
    dryRun: input.dryRun,
    with: Option.getOrUndefined(input.with),
    without: Option.getOrUndefined(input.without),
  }).pipe(
    Effect.scoped,
    Effect.tapCause((cause) => Console.error(diagnostic(cause))),
  ),
).pipe(
  Command.withDescription(
    'Install the skills in this checkout for every agent found in your home directory, or into one folder. Adds new skills, updates changed ones and removes skills the checkout dropped.',
  ),
  Command.withExamples([
    {
      command: 'sakto install -n',
      description: 'Preview the changes',
    },
    {
      command: 'sakto install --with tickets',
      description: 'Also install the optional tickets skill, which needs Linear',
    },
  ]),
);

const checkCommand = Command.make('check', {}, () =>
  check().pipe(Effect.tapCause((cause) => Console.error(diagnostic(cause)))),
).pipe(
  Command.withDescription(
    'Report whether each agent profile in your home directory has the skills in this checkout. Changes nothing.',
  ),
);

Command.make('sakto').pipe(
  Command.withSubcommands([installCommand, checkCommand]),
  Command.run({ version: metadata.version }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain({ disableErrorReporting: true }),
);
