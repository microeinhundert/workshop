import { Effect, Stdio } from 'effect';
import { Command } from 'effect/cli';

import { needsNoClient, stageCommand, wholeStageCommand } from '#src/app/cli/stage-command.ts';

/**
 * Version the command line reports; the workspace is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * Runs `stage <command>` on the arguments of the process: with the subcommands that need no Remote Control client where
 * they name one of those, and otherwise with every one, for `sitting`, `remote`, the help and a name that is none.
 */
export const runStageCommand = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  if (needsNoClient(args)) {
    return yield* Command.run(stageCommand, {
      version: VERSION,
    });
  }

  const whole = yield* wholeStageCommand;

  return yield* Command.run(whole, {
    version: VERSION,
  });
});
