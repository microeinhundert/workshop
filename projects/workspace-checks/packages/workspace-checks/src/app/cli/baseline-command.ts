// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { answering } from '@microeinhundert/effect-kit';
import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { ChecksFailed } from '#src/app/cli/command-failures.ts';
import { ChecksFlag, RootFlag, type RunFlags } from '#src/app/cli/command-flags.ts';
import { counted } from '#src/app/cli/command-output.ts';
import { commandFailure, configuredRun } from '#src/app/cli/configured-run.ts';
import { checkBaseline, syncBaseline } from '#src/features/baseline/lib/baseline-sync.ts';

/**
 * Writes the baseline from the Violations the configured Checks, or the ones
 * `--check` names, find, and prints how many entries it added and removed.
 */
const sync = Effect.fn('sync')(function* (flags: RunFlags) {
  const { config, options } = yield* configuredRun(flags);
  const synced = yield* syncBaseline(config, options).pipe(Effect.mapError(commandFailure));

  yield* Console.log(`Wrote ${synced.file}: ${counted(synced.added, 'entry', 'entries')} added, ${synced.removed} removed.`);
}, answering);

/**
 * Fails with `ChecksFailed` when the baseline differs from what `baseline sync`
 * would write with the same flags, and prints that it holds it otherwise.
 */
const check = Effect.fn('check')(function* (flags: RunFlags) {
  const { config, options } = yield* configuredRun(flags);
  const checked = yield* checkBaseline(config, options).pipe(Effect.mapError(commandFailure));

  if (!checked.stale) {
    return yield* Console.log(`${checked.file} holds the baseline \`workspace-checks baseline sync\` would write.`);
  }

  return yield* ChecksFailed.make({
    message: `The baseline ${checked.file} is stale: \`workspace-checks baseline sync\` would add ${counted(checked.added, 'entry', 'entries')} and remove ${checked.removed}, or write it in its sorted order.\nFix: Run \`workspace-checks baseline sync\` and commit ${checked.file}.`,
  });
}, answering);

/**
 * `baseline sync`: writes the baseline.
 */
const syncCommand = Command.make(
  'sync',
  {
    checks: ChecksFlag,
    root: RootFlag,
  },
  sync,
).pipe(Command.withDescription('Write the Violations the configured Checks find to the baseline, sorted, and print how many entries it added and removed'));

/**
 * `baseline check`: fails when the baseline is stale.
 */
const checkCommand = Command.make(
  'check',
  {
    checks: ChecksFlag,
    root: RootFlag,
  },
  check,
).pipe(Command.withDescription('Fail when the baseline differs from what `baseline sync` would write'));

/**
 * `baseline`: the Violations the repository is known to have.
 */
export const baselineCommand = Command.make('baseline').pipe(Command.withDescription('The baseline, the Violations the repository is known to have, written from what the Checks find'), Command.withSubcommands([syncCommand, checkCommand]));
