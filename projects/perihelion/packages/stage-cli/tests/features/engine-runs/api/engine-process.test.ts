import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping, HANGING, lostSpawner, type ProcessAnswer, signalled, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, Option, PlatformError, Runtime } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { runTool } from '#src/features/engine-runs/api/engine-process.ts';
import { EngineRunFailed, EngineRunSignalled, EngineRunTimedOut, EngineRunUnfinished } from '#src/features/engine-runs/model/engine-run-failures.ts';
import type { ToolRun } from '#src/features/engine-runs/model/engine-run.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';

/**
 * A run of the editor in a project folder, which takes no turn here.
 */
const EDITOR_RUN: ToolRun = {
  args: ['/stage/Perihelion.uproject'],
  clears: [],
  command: '/engine/UnrealEditor',
  cwd: '/stage',
  deadline: Duration.infinity,
  environment: {
    UE_SKIP_UBT_SDK_SETUP: '1',
  },
  kind: 'tool',
  title: 'The editor',
};

/**
 * A run that has a deadline.
 */
const CAPTURE_RUN: ToolRun = {
  ...EDITOR_RUN,
  deadline: Duration.minutes(65),
  title: 'The capture',
};

/**
 * A run whose title is a plural.
 */
const TESTS_RUN: ToolRun = {
  ...CAPTURE_RUN,
  title: 'The Automation tests',
};

/**
 * What the failure says of an editor the platform lost.
 */
const LOST_EDITOR = "The editor started, but the run's end could not be observed, so it may still run: ChildProcess.exitCode failed with Unknown (the child was lost).";

/**
 * A process that ends with the given exit code.
 */
const endingWith = (exitCode: number) => {
  return (): ProcessAnswer => {
    return {
      exitCode,
      stderr: '',
      stdout: '',
    };
  };
};

layer(NodeServices.layer)('Running an engine program', (it) => {
  it.effect('runs the program in the project folder with the variables it adds to its environment, sharing the terminal', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(runTool(EDITOR_RUN));

      assertSuccess(result, undefined);

      assert.deepStrictEqual(
        Array.map(processes, ({ cwd, env, inheritsTerminal, line }) => {
          return {
            cwd,
            env,
            inheritsTerminal,
            line,
          };
        }),
        [
          {
            cwd: Option.some('/stage'),
            env: {
              extends: true,
              variables: {
                UE_SKIP_UBT_SDK_SETUP: '1',
              },
            },
            inheritsTerminal: true,
            line: '/engine/UnrealEditor /stage/Perihelion.uproject',
          },
        ],
      );
    });
  });

  it.effect("fails with EngineRunFailed, ending the process with the engine's own exit code, where the program does not end with 0", () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runTool(EDITOR_RUN), endingWith(3));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunFailed.make({
          exitCode: 3,
          message: 'The editor ended with exit code 3',
        }),
      );
      assert.strictEqual(failure[Runtime.errorExitCode], 3);
      assert.isFalse(failure[Runtime.errorReported]);
    });
  });

  it.effect('fails with EngineRunSignalled, naming the run and the signal, where a signal ends the program', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runTool(EDITOR_RUN), Function.constant(signalled('SIGTERM')));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunSignalled.make({
          message: 'The editor ended with the signal SIGTERM.',
          signal: 'SIGTERM',
        }),
      );
    });
  });

  it.effect('fails with EngineRunSignalled naming the likely cause and what to do, where SIGKILL ends the program, as the system ends one when it runs out of memory', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runTool(EDITOR_RUN), Function.constant(signalled('SIGKILL')));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunSignalled.make({
          message: 'The editor ended with the signal SIGKILL, which the system sends to the largest process when it runs out of memory: run it again with no other engine run, build or test beside it.',
          signal: 'SIGKILL',
        }),
      );
    });
  });

  it.effect("fails with EngineRunUnfinished, naming the run and the platform's reason, where the program cannot be started", () => {
    return Effect.gen(function* () {
      const failure = yield* runTool(EDITOR_RUN).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message: 'The editor could not be started: ChildProcess.spawn failed with NotFound.',
        }),
      );
    });
  });

  it.effect('fails with EngineRunUnfinished, saying that the program started and may still run, where its end cannot be observed', () => {
    return Effect.gen(function* () {
      const failure = yield* runTool(EDITOR_RUN).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, lostSpawner), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message: LOST_EDITOR,
        }),
      );
    });
  });

  it.effect.each([
    {
      error: PlatformError.systemError({
        _tag: 'PermissionDenied',
        description: 'the program is not executable',
        method: 'spawn',
        module: 'ChildProcess',
        pathOrDescriptor: '/engine/UnrealEditor',
      }),
      message: 'The editor could not be started: ChildProcess.spawn failed with PermissionDenied on /engine/UnrealEditor (the program is not executable).',
    },
    {
      error: PlatformError.badArgument({
        description: 'the working folder is no folder',
        method: 'spawn',
        module: 'ChildProcess',
      }),
      message: 'The editor could not be started: ChildProcess.spawn refused its arguments (the working folder is no folder).',
    },
  ])("words the platform's reason from its own fields, $message", ({ error, message }) => {
    return Effect.gen(function* () {
      const refusing = ChildProcessSpawner.make(() => {
        return Effect.fail(error);
      });

      const failure = yield* runTool(EDITOR_RUN).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, refusing), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message,
        }),
      );
    });
  });

  it.effect('stops a program that still runs at its deadline, as one that hangs while it crashes, and fails with EngineRunTimedOut, naming the run and the deadline', () => {
    return Effect.gen(function* () {
      const fiber = yield* forkUntilSleeping(withScriptedProcesses(runTool(CAPTURE_RUN), Function.constant(HANGING)), CAPTURE_RUN.deadline);

      yield* TestClock.adjust(CAPTURE_RUN.deadline);

      const { result } = yield* Fiber.join(fiber);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunTimedOut.make({
          message: 'The capture had not finished after 1h 5m, so the run was stopped.',
        }),
      );
    });
  });

  it.effect('says of a run whose title is a plural what ended it in words that read right of several', () => {
    return Effect.gen(function* () {
      const { result: ended } = yield* withScriptedProcesses(runTool(TESTS_RUN), Function.constant(signalled('SIGSEGV')));
      const crashed = yield* Effect.flip(Effect.fromResult(ended));
      const lost = yield* runTool(TESTS_RUN).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, lostSpawner), Effect.flip);
      const fiber = yield* forkUntilSleeping(withScriptedProcesses(runTool(TESTS_RUN), Function.constant(HANGING)), TESTS_RUN.deadline);

      yield* TestClock.adjust(TESTS_RUN.deadline);

      const { result: stopped } = yield* Fiber.join(fiber);
      const late = yield* Effect.flip(Effect.fromResult(stopped));

      assert.deepStrictEqual(
        [crashed.message, lost.message, late.message],
        [
          'The Automation tests ended with the signal SIGSEGV.',
          "The Automation tests started, but the run's end could not be observed, so it may still run: ChildProcess.exitCode failed with Unknown (the child was lost).",
          'The Automation tests had not finished after 1h 5m, so the run was stopped.',
        ],
      );
    });
  });
});
