import { Data, Effect, PlatformError } from 'effect';
import type { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How a stand-in process ends, as a hand-built `ChildProcessSpawner.makeHandle` reports it.
 */
export interface StandInExit {
  /**
   * Its exit code.
   */
  readonly exitCode: Effect.Effect<ChildProcessSpawner.ExitCode, PlatformError.PlatformError>;
  /**
   * Says whether it exited with a code or a signal ended it.
   */
  readonly exitStatus: Effect.Effect<ChildProcessSpawner.ExitStatus, PlatformError.PlatformError>;
}

/**
 * The constructors of Effect's `ChildProcessSpawner.ExitStatus`, which the platform module does not export.
 */
const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>();

/**
 * The exit status of a stand-in process that exits with the code `exitCode` gives, or fails as it does: a normal exit,
 * never a signal.
 */
export const exitStatusOf = <Failure>(exitCode: Effect.Effect<ChildProcessSpawner.ExitCode, Failure>) => {
  return Effect.map(exitCode, (code) => {
    return ExitStatus.Exited({
      code,
    });
  });
};

/**
 * A stand-in process that exits with the given code.
 */
export const exitedWith = (code: ChildProcessSpawner.ExitCode): StandInExit => {
  return {
    exitCode: Effect.succeed(code),
    exitStatus: exitStatusOf(Effect.succeed(code)),
  };
};

/**
 * A stand-in process whose exit cannot be observed: both its exit code and its exit status fail with the given error.
 */
export const unobservedExit = (failure: PlatformError.PlatformError): StandInExit => {
  return {
    exitCode: Effect.fail(failure),
    exitStatus: Effect.fail(failure),
  };
};

/**
 * A stand-in process that ends only once the given effect does, which never succeeds: `Effect.never`, or a pause
 * before it.
 */
export const lastingExit = (wait: Effect.Effect<never>): StandInExit => {
  return {
    exitCode: wait,
    exitStatus: wait,
  };
};

/**
 * A stand-in process that a signal ends: its exit status names the signal, and its exit code fails as Node's spawner's
 * does for a process with no code.
 */
export const signalledExit = (signal: ChildProcess.Signal): StandInExit => {
  return {
    exitCode: Effect.fail(
      PlatformError.systemError({
        _tag: 'Unknown',
        cause: new Error(`Process interrupted due to receipt of signal: '${signal}'`),
        description: `Process interrupted due to receipt of signal: '${signal}'`,
        method: 'exitCode',
        module: 'ChildProcess',
      }),
    ),
    exitStatus: Effect.succeed(
      ExitStatus.Signaled({
        signal,
      }),
    ),
  };
};
