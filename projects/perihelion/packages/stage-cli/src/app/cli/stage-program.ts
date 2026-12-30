import { Effect, Stdio } from 'effect';
import { Command } from 'effect/cli';

import { needsNoClient, stageCommand, wholeStageCommand } from '#src/app/cli/stage-command.ts';
import { checkStageProject } from '#src/shared/api/stage-project.ts';

/**
 * Runs `stage <command>` on the arguments of the process: with the subcommands that need no Remote Control
 * client where they name one of those, and otherwise with every one, for `sitting`, `remote`, the help and
 * a name that is none. Outside the folder of a stage, only `--help` and the other built-in flags are answered.
 */
export const stageProgram = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;

  if (needsNoClient(args)) {
    return yield* Command.run(Command.provideEffectDiscard(stageCommand, checkStageProject), {
      version: '0.0.0',
    });
  }

  const whole = yield* wholeStageCommand;

  return yield* Command.run(Command.provideEffectDiscard(whole, checkStageProject), {
    version: '0.0.0',
  });
});
