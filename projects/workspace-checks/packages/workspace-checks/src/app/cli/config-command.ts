// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { answering } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, Option } from 'effect';
import { Command } from 'effect/cli';

import { RootFlag } from '#src/app/cli/command-flags.ts';
import { counted } from '#src/app/cli/command-output.ts';
import { configuredRun } from '#src/app/cli/configured-run.ts';

/**
 * Loads the configuration `--config` names, or the one at the repository root, with every
 * configuration it extends and every entry's options decoded, and prints its Checks, running
 * none; fails with `CommandFailed`, naming the problem and its fix, when it cannot be used.
 */
const checkConfig = Effect.fn('checkConfig')(function* (flags: { readonly root: Option.Option<string> }) {
  const { config, file } = yield* configuredRun({
    checks: Option.none(),
    root: flags.root,
  });

  const ids = Array.map(config.checks, (check) => {
    return check.id;
  });

  yield* Console.log(`${file} loads, with ${counted(ids.length, 'Check')}${Array.isReadonlyArrayNonEmpty(ids) ? `: ${Array.join(ids, ', ')}` : ''}.`);
}, answering);

/**
 * `config check`: whether the configuration can be used as it is.
 */
const checkCommand = Command.make(
  'check',
  {
    root: RootFlag,
  },
  checkConfig,
).pipe(Command.withDescription('Load the configuration and every configuration it extends, decode every entry and name the problem and its fix, without running a Check'));

/**
 * `config`: the workspace-checks configuration.
 */
export const configCommand = Command.make('config').pipe(Command.withDescription('The workspace-checks configuration'), Command.withSubcommands([checkCommand]));
