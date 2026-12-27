import { PROCESS_GRACE, type ProcessSignalled, runProcessUntilExit } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, type PlatformError, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { CommandOutcome } from '#src/features/stop-command/model/check-report.ts';
import { StopCommandFailed } from '#src/features/stop-command/model/stop-command-failures.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The name `bash` gives a stop command's script as `$0`.
 */
const SCRIPT_NAME = 'harness-kit-stop-command';

/**
 * The script `bash` runs for a stop command: standard error joined to standard output, then the environment setup,
 * whose failure does not stop the command, then the command, whose exit code is the script's.
 */
const scriptOf = (command: string, envSetup: Option.Option<string>) => {
  return Array.join(['exec 2>&1', ...Option.toArray(envSetup), command], '\n');
};

/**
 * How a run of `bash` in the given folder that could not run or was stopped by a signal fails: `StopCommandFailed`.
 */
const runFailures = (root: string) => {
  return {
    PlatformError: (error: PlatformError.PlatformError) => {
      return Effect.fail(
        StopCommandFailed.make({
          message: `bash could not run the stop command in ${shownName(root)}: ${error.message}`,
        }),
      );
    },
    ProcessSignalled: (error: ProcessSignalled) => {
      return Effect.fail(
        StopCommandFailed.make({
          message: `The stop command in ${shownName(root)} was stopped by ${error.signal}`,
        }),
      );
    },
  };
};

/**
 * Runs a stop command once with `bash` in the given folder, until it exits: a program it leaves running does not hold
 * the stop.
 */
const runOnce = Effect.fnUntraced(function* (root: string, script: string) {
  const run = yield* runProcessUntilExit(
    ChildProcess.make('bash', ['-c', script, SCRIPT_NAME], {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.catchTags(runFailures(root)));

  const outcome: CommandOutcome = {
    exitCode: run.exitCode,
    output: String.concat(run.stdout, run.stderr),
  };

  return outcome;
});

/**
 * A stop command to run.
 */
interface CheckCommand {
  /**
   * The command to run.
   */
  readonly command: string;
  /**
   * What runs before the command in the same shell.
   */
  readonly envSetup: Option.Option<string>;
  /**
   * The exit codes after which the command runs once more.
   */
  readonly retryOn: readonly number[];
}

/**
 * How a stop command ended.
 */
export interface CheckResult {
  /**
   * How its last run ended.
   */
  readonly outcome: CommandOutcome;
  /**
   * Whether it ran twice.
   */
  readonly retried: boolean;
}

/**
 * Runs a stop command with `bash` in the given folder, after its environment setup in the same shell, and once more
 * when it exits with one of its retry codes (an interruption, say); gives how its last run ended and whether it ran
 * twice. Fails with `StopCommandFailed` when `bash` cannot run or is stopped by a signal.
 */
export const runCheckCommand = Effect.fn('runCheckCommand')(function* (root: string, check: CheckCommand) {
  const script = scriptOf(check.command, check.envSetup);
  const first = yield* runOnce(root, script);

  const retried = Array.contains(check.retryOn, first.exitCode);

  const result: CheckResult = {
    outcome: retried ? yield* runOnce(root, script) : first,
    retried,
  };

  return result;
});
