import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, Schema } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import metadata from '../../package.json' with { type: 'json' };
import { diagnostic } from './diagnostic.ts';
import { install } from './install.ts';

const destination = Flag.String('destination').pipe(
  Flag.withAlias('d'),
  Flag.withSchema(Schema.NonEmptyString.check(Schema.isPattern(/\S/u))),
  Flag.withDescription('Directory that holds installed skills'),
);

const dryRun = Flag.Literals('dry-run', ['true']).pipe(
  Flag.withAlias('n'),
  Flag.withOptionalValue('true'),
  Flag.map(() => true),
  Flag.withDefault(false),
  Flag.withDescription('Preview changes without writing files'),
);

const skills = Argument.String('skill').pipe(
  Argument.variadic(),
  Argument.withDescription('Skill names. Omit to install all skills.'),
);

const run = (options: Parameters<typeof install>[0]) =>
  install(options).pipe(
    Effect.scoped,
    Effect.tapCause((cause) => Console.error(diagnostic(cause))),
  );

const installCommand = Command.make('install', { destination, dryRun, skills }, run).pipe(
  Command.withDescription('Install or update skills from this checkout.'),
  Command.withExamples([
    {
      command: 'sakto install -d ~/.agents/skills -n investigate',
      description: 'Preview installing investigate',
    },
  ]),
);

const updateCommand = Command.make('update', { destination, dryRun }, (options) =>
  run({ ...options, skills: 'installed' }),
).pipe(
  Command.withDescription(
    'Update the skills a directory holds from this checkout. Add new skills if `sakto install` ran on it without skill names, or else list them.',
  ),
  Command.withExamples([
    {
      command: 'sakto update -d ~/.agents/skills -n',
      description: 'Preview updating the installed skills',
    },
  ]),
);

Command.make('sakto').pipe(
  Command.withSubcommands([installCommand, updateCommand]),
  Command.run({ version: metadata.version }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain({ disableErrorReporting: true }),
);
