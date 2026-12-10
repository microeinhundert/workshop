// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { printGates } from '#src/features/gate/lib/gates-resolve.ts';

/**
 * Prints the gates of the repository with the configuration `--config` names.
 */
const printConfiguredGates = Effect.fn('printConfiguredGates')(function* (json: boolean) {
  const configFlag = yield* ConfigFlag;

  return yield* printGates(configFlag, json);
});

/**
 * `gates resolve`: the gates of the repository the session works in.
 */
const resolveCommand = Command.make(
  'resolve',
  {
    json: Flag.Boolean('json').pipe(Flag.withDefault(false), Flag.withDescription('Print the gates as one JSON array of {name, run, exclusive, timeout} instead of one command line per line')),
  },
  ({ json }) => {
    return printConfiguredGates(json);
  },
).pipe(Command.withDescription("Print the repository's gates: the project's own list, else its kind's default, then the derived gates the working copy calls for"));

/**
 * `gates`: the checks a repository must pass.
 */
export const gatesCommand = Command.make('gates').pipe(Command.withDescription('The checks a repository must pass'), Command.withSubcommands([resolveCommand]));
