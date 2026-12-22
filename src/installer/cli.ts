import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import metadata from '../../package.json' with { type: 'json' };
import { check } from './check.ts';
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

const installCommand = Command.make('install', { destination, dryRun }, (options) =>
  install(options).pipe(
    Effect.scoped,
    Effect.tapCause((cause) => Console.error(diagnostic(cause))),
  ),
).pipe(
  Command.withDescription(
    'Make a directory hold every skill in this checkout: add new skills, update changed ones and remove skills the checkout dropped.',
  ),
  Command.withExamples([
    {
      command: 'sakto install -d ~/.agents/skills -n',
      description: 'Preview the changes',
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
