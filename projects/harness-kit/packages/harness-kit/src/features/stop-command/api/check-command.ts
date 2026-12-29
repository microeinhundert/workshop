import { type Deadline, PROCESS_GRACE, type ProcessLost, type ProcessNotStarted, type ProcessSignalled } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { runInTimeLeft } from '#src/features/scoped-check/api/check-process.ts';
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
  /**
   * How a `bash` that could not be started, or not watched to its end, fails.
   */
  const notRun = (error: ProcessLost | ProcessNotStarted) => {
    return Effect.fail(
      StopCommandFailed.make({
        message: `bash could not run the stop command in ${shownName(root)}: ${error.message}`,
      }),
    );
  };

  return {
    ProcessLost: notRun,
    ProcessNotStarted: notRun,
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
 * Runs a stop command once with `bash` in the given folder, in the time left until the deadline and until it exits: a
 * program it leaves running does not hold the stop. Gives none where it did not end in time.
 */
const runOnce = Effect.fnUntraced(function* (root: string, script: string, deadline: Deadline) {
  const run = yield* runInTimeLeft(
    deadline,
    ChildProcess.make('bash', ['-c', script, SCRIPT_NAME], {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.catchTags(runFailures(root)));

  return Option.map(run, ({ exitCode, stderr, stdout }): CommandOutcome => {
    return {
      exitCode,
      output: String.concat(stdout, stderr),
    };
  });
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
   * When its time is up, both runs together.
   */
  readonly deadline: Deadline;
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
 * Runs a stop command with `bash` in the given folder, after its environment setup in the same
 * shell, and once more when it exits with one of its retry codes (an interruption, say); gives how
 * its last run ended and whether it ran twice; none where it did not end in its time, or had none
 * left to start in. Fails with `StopCommandFailed` when `bash` cannot run or is stopped by a signal.
 */
export const runCheckCommand = Effect.fn('runCheckCommand')(function* (root: string, { command, deadline, envSetup, retryOn }: CheckCommand) {
  const run = runOnce(root, scriptOf(command, envSetup), deadline);
  const first = yield* run;

  const retried = Option.exists(first, ({ exitCode }) => {
    return Array.contains(retryOn, exitCode);
  });

  const last = retried ? yield* run : first;

  return Option.map(last, (outcome): CheckResult => {
    return {
      outcome,
      retried,
    };
  });
});
